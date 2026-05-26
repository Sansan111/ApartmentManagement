import cron from 'node-cron';
import { pool } from '../db/client';
import { generateMonthlyDrafts } from '../routes/invoices';
import { notify } from '../lib/notifications';

export function startJobs() {
  // Run on the 1st of every month at 01:00
  cron.schedule('0 1 1 * *', async () => {
    console.log('[CRON] Generating monthly draft invoices...');
    try {
      const count = await generateMonthlyDrafts();
      console.log(`[CRON] Generated ${count} draft invoice(s)`);
    } catch (err) {
      console.error('[CRON] Monthly invoice generation failed:', err);
    }
  });

  // Daily at 08:00 — alert owners about contracts expiring in 30 days
  cron.schedule('0 8 * * *', async () => {
    console.log('[CRON] Checking expiring contracts...');
    try {
      const expiring = await pool.query(
        `SELECT c.id, c.organization_id, c.end_date, u.name AS unit_name, t.name AS tenant_name
         FROM contracts c
         JOIN units u ON u.id = c.unit_id
         JOIN users t ON t.id = c.tenant_id
         WHERE c.status = 'active'
           AND c.end_date BETWEEN now() AND now() + interval '30 days'`,
      );

      for (const c of expiring.rows) {
        const owners = await pool.query(
          `SELECT id FROM users WHERE organization_id = $1 AND role = 'owner' AND is_active = true`,
          [c.organization_id],
        );
        for (const owner of owners.rows) {
          await notify(
            c.organization_id,
            owner.id,
            'Contract Expiring Soon',
            `Contract for ${c.unit_name} (${c.tenant_name}) expires on ${new Date(c.end_date).toLocaleDateString('en-GB')}.`,
          );
        }
      }
    } catch (err) {
      console.error('[CRON] Expiry check failed:', err);
    }
  });

  // Daily at midnight — transition expired active contracts to expired_month_to_month
  cron.schedule('0 0 * * *', async () => {
    try {
      const result = await pool.query(
        `UPDATE contracts SET status = 'expired_month_to_month'
         WHERE status = 'active' AND end_date < now()
         RETURNING id`,
      );
      if (result.rows.length > 0) {
        console.log(`[CRON] Transitioned ${result.rows.length} contract(s) to month-to-month`);
      }
    } catch (err) {
      console.error('[CRON] Contract expiry transition failed:', err);
    }
  });
}
