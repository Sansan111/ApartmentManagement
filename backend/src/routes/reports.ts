import { FastifyInstance } from 'fastify';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';

export async function reportRoutes(fastify: FastifyInstance) {
  // GET /reports/overview — Owner only
  fastify.get(
    '/reports/overview',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { organization_id } = request.user;

      const [occupancy, invoiceStats, revenueChart, expiringContracts] = await Promise.all([
        // Occupancy per building
        pool.query(
          `SELECT b.id, b.name,
            COUNT(u.id) AS total_units,
            COUNT(u.id) FILTER (WHERE u.status = 'occupied') AS occupied_units,
            COUNT(u.id) FILTER (WHERE u.status = 'vacant') AS vacant_units
           FROM buildings b
           JOIN floors f ON f.building_id = b.id
           JOIN units u ON u.floor_id = f.id
           WHERE b.organization_id = $1
           GROUP BY b.id ORDER BY b.name`,
          [organization_id],
        ),

        // Invoice status counts + values for current month
        pool.query(
          `SELECT
            COUNT(*) FILTER (WHERE status = 'draft') AS draft_count,
            COALESCE(SUM(total_amount) FILTER (WHERE status = 'draft'), 0) AS draft_total,
            COUNT(*) FILTER (WHERE status = 'published') AS published_count,
            COALESCE(SUM(total_amount) FILTER (WHERE status = 'published'), 0) AS published_total,
            COUNT(*) FILTER (WHERE status = 'paid') AS paid_count,
            COALESCE(SUM(total_amount) FILTER (WHERE status = 'paid'), 0) AS paid_total,
            COUNT(*) FILTER (WHERE status = 'published' AND published_at < now() - interval '1 day' * o.overdue_threshold_days) AS overdue_count,
            COALESCE(SUM(total_amount) FILTER (WHERE status = 'published' AND published_at < now() - interval '1 day' * o.overdue_threshold_days), 0) AS overdue_total
           FROM invoices i, organizations o
           WHERE i.organization_id = $1 AND o.id = $1
             AND i.type = 'monthly'
             AND billing_month = date_trunc('month', now())`,
          [organization_id],
        ),

        // Revenue chart: last 12 months
        pool.query(
          `SELECT to_char(billing_month, 'YYYY-MM') AS month,
                  COALESCE(SUM(total_amount) FILTER (WHERE status = 'paid'), 0) AS revenue
           FROM invoices
           WHERE organization_id = $1
             AND type = 'monthly'
             AND billing_month >= date_trunc('month', now()) - interval '11 months'
           GROUP BY billing_month
           ORDER BY billing_month`,
          [organization_id],
        ),

        // Contracts expiring within 30 days
        pool.query(
          `SELECT c.id, c.end_date, c.status, u.name AS unit_name, t.name AS tenant_name
           FROM contracts c
           JOIN units u ON u.id = c.unit_id
           JOIN users t ON t.id = c.tenant_id
           WHERE c.organization_id = $1
             AND c.status = 'active'
             AND c.end_date BETWEEN now() AND now() + interval '30 days'
           ORDER BY c.end_date`,
          [organization_id],
        ),
      ]);

      const totalUnits = occupancy.rows.reduce((s: number, b: any) => s + parseInt(b.total_units), 0);
      const occupiedUnits = occupancy.rows.reduce((s: number, b: any) => s + parseInt(b.occupied_units), 0);

      // Pending verification count
      const pendingVerification = await pool.query(
        `SELECT COUNT(*) AS count, COALESCE(SUM(p.amount),0) AS total
         FROM payments p WHERE p.organization_id = $1 AND p.status = 'pending_verification'`,
        [organization_id],
      );

      // Expired month-to-month count
      const mtmCount = await pool.query(
        `SELECT COUNT(*) AS count FROM contracts WHERE organization_id = $1 AND status = 'expired_month_to_month'`,
        [organization_id],
      );

      return reply.send({
        occupancy: {
          total_units: totalUnits,
          occupied_units: occupiedUnits,
          vacant_units: totalUnits - occupiedUnits,
          occupancy_rate: totalUnits > 0 ? ((occupiedUnits / totalUnits) * 100).toFixed(1) : '0.0',
          by_building: occupancy.rows,
        },
        invoices: invoiceStats.rows[0],
        pending_verification: pendingVerification.rows[0],
        revenue_chart: revenueChart.rows,
        expiring_contracts: expiringContracts.rows,
        month_to_month_count: parseInt(mtmCount.rows[0].count),
      });
    },
  );

  // GET /reports/notifications — user's notifications
  fastify.get('/notifications', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, sub } = request.user;
    const result = await pool.query(
      'SELECT * FROM notifications WHERE organization_id = $1 AND user_id = $2 ORDER BY created_at DESC LIMIT 50',
      [organization_id, sub],
    );
    return reply.send(result.rows);
  });

  // POST /notifications/:id/read
  fastify.post('/notifications/:id/read', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await pool.query('UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2', [id, request.user.sub]);
    return reply.code(204).send();
  });
}
