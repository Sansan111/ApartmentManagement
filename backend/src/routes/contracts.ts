import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { hashPassword } from '../lib/password';
import { getDaysInMonth } from '../lib/dateUtils';

export async function contractRoutes(fastify: FastifyInstance) {
  // GET /contracts
  fastify.get('/contracts', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id } = request.user;
    const { status } = request.query as { status?: string };

    const where = status
      ? `WHERE c.organization_id = $1 AND c.status = $2`
      : `WHERE c.organization_id = $1`;
    const params = status ? [organization_id, status] : [organization_id];

    const result = await pool.query(
      `SELECT c.*, u.name AS unit_name, t.name AS tenant_name, t.email AS tenant_email
       FROM contracts c
       JOIN units u ON u.id = c.unit_id
       JOIN users t ON t.id = c.tenant_id
       ${where}
       ORDER BY c.created_at DESC`,
      params,
    );
    return reply.send(result.rows);
  });

  // GET /contracts/:id
  fastify.get('/contracts/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id } = request.user;

    const contract = await pool.query(
      `SELECT c.*, u.name AS unit_name, t.name AS tenant_name, t.email AS tenant_email, t.id AS tenant_user_id
       FROM contracts c
       JOIN units u ON u.id = c.unit_id
       JOIN users t ON t.id = c.tenant_id
       WHERE c.id = $1 AND c.organization_id = $2`,
      [id, organization_id],
    );
    if (!contract.rows[0]) return reply.code(404).send({ error: 'Not found' });

    const fees = await pool.query('SELECT * FROM recurring_fees WHERE contract_id = $1', [id]);
    const invoices = await pool.query(
      'SELECT id, type, status, billing_month, total_amount, created_at FROM invoices WHERE contract_id = $1 ORDER BY created_at DESC',
      [id],
    );

    return reply.send({ ...contract.rows[0], recurring_fees: fees.rows, invoices: invoices.rows });
  });

  // POST /contracts — Owner creates a Contract (also creates Tenant user if new)
  fastify.post(
    '/contracts',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const schema = z.object({
        unit_id: z.string().uuid(),
        start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        rent_amount: z.number().positive(),
        deposit_amount: z.number().min(0),
        tenant: z.object({
          name: z.string().min(1),
          email: z.string().email(),
          phone: z.string().optional(),
          password: z.string().min(8),
        }),
        recurring_fees: z.array(z.object({ name: z.string().min(1), amount: z.number().positive() })).default([]),
        water_move_in_reading: z.number().min(0),
        electricity_move_in_reading: z.number().min(0),
      });

      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });

      const { organization_id, sub: created_by } = request.user;
      const { unit_id, start_date, end_date, rent_amount, deposit_amount, tenant, recurring_fees, water_move_in_reading, electricity_move_in_reading } = parsed.data;

      // Check unit is vacant and belongs to org
      const unit = await pool.query(
        'SELECT status FROM units WHERE id = $1 AND organization_id = $2',
        [unit_id, organization_id],
      );
      if (!unit.rows[0]) return reply.code(404).send({ error: 'Unit not found' });
      if (unit.rows[0].status !== 'vacant') return reply.code(409).send({ error: 'Unit is already occupied' });

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Create or fetch tenant user
        let tenantId: string;
        const existing = await client.query('SELECT id FROM users WHERE email = $1', [tenant.email]);
        if (existing.rows[0]) {
          tenantId = existing.rows[0].id;
        } else {
          const hash = await hashPassword(tenant.password);
          const u = await client.query(
            'INSERT INTO users (organization_id, email, password_hash, role, name) VALUES ($1,$2,$3,$4,$5) RETURNING id',
            [organization_id, tenant.email, hash, 'tenant', tenant.name],
          );
          tenantId = u.rows[0].id;
        }

        // Create contract
        const contractResult = await client.query(
          `INSERT INTO contracts (organization_id, unit_id, tenant_id, start_date, end_date, rent_amount, deposit_amount)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
          [organization_id, unit_id, tenantId, start_date, end_date, rent_amount, deposit_amount],
        );
        const contractId = contractResult.rows[0].id;

        // Recurring fees
        for (const fee of recurring_fees) {
          await client.query(
            'INSERT INTO recurring_fees (organization_id, contract_id, name, amount) VALUES ($1,$2,$3,$4)',
            [organization_id, contractId, fee.name, fee.amount],
          );
        }

        // Move-in meter readings (baseline — produce no charge)
        await client.query(
          'INSERT INTO meter_readings (organization_id, unit_id, contract_id, type, reading, is_move_in, read_by) VALUES ($1,$2,$3,$4,$5,true,$6)',
          [organization_id, unit_id, contractId, 'water', water_move_in_reading, created_by],
        );
        await client.query(
          'INSERT INTO meter_readings (organization_id, unit_id, contract_id, type, reading, is_move_in, read_by) VALUES ($1,$2,$3,$4,$5,true,$6)',
          [organization_id, unit_id, contractId, 'electricity', electricity_move_in_reading, created_by],
        );

        // Mark unit as occupied
        await client.query('UPDATE units SET status = $1 WHERE id = $2', ['occupied', unit_id]);

        // Generate Move-in Invoice
        const startDt = new Date(start_date);
        const daysInMonth = getDaysInMonth(startDt.getFullYear(), startDt.getMonth());
        const remainingDays = daysInMonth - startDt.getDate() + 1;
        const proratedRent = parseFloat(((rent_amount / daysInMonth) * remainingDays).toFixed(2));
        const recurringTotal = recurring_fees.reduce((s, f) => s + f.amount, 0);
        const totalAmount = proratedRent + deposit_amount + recurringTotal;

        const invoiceResult = await client.query(
          `INSERT INTO invoices
             (organization_id, contract_id, unit_id, tenant_id, type, status,
              rent_amount, deposit_amount, total_amount)
           VALUES ($1,$2,$3,$4,'move_in','published',$5,$6,$7)
           RETURNING id`,
          [organization_id, contractId, unit_id, tenantId, proratedRent, deposit_amount, totalAmount],
        );
        const invoiceId = invoiceResult.rows[0].id;

        // Line items for recurring fees on move-in invoice
        for (const fee of recurring_fees) {
          await client.query(
            'INSERT INTO invoice_line_items (organization_id, invoice_id, type, description, amount) VALUES ($1,$2,$3,$4,$5)',
            [organization_id, invoiceId, 'recurring_fee', fee.name, fee.amount],
          );
        }

        await client.query('UPDATE invoices SET published_at = now() WHERE id = $1', [invoiceId]);
        await client.query('COMMIT');

        return reply.code(201).send({
          contract_id: contractId,
          invoice_id: invoiceId,
          move_in_invoice_total: totalAmount,
          prorated_rent: proratedRent,
        });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );

  // POST /contracts/:id/renew — Owner only
  fastify.post(
    '/contracts/:id/renew',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id, sub: created_by } = request.user;

      const schema = z.object({
        start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        rent_amount: z.number().positive(),
        deposit_amount: z.number().min(0),
        roll_over_deposit: z.boolean().default(false),
        recurring_fees: z.array(z.object({ name: z.string(), amount: z.number().positive() })).default([]),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const old = await pool.query(
        'SELECT * FROM contracts WHERE id = $1 AND organization_id = $2',
        [id, organization_id],
      );
      if (!old.rows[0]) return reply.code(404).send({ error: 'Contract not found' });
      if (old.rows[0].status === 'terminated') return reply.code(409).send({ error: 'Contract already terminated' });

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const { start_date, end_date, rent_amount, deposit_amount, roll_over_deposit, recurring_fees } = parsed.data;
        const dep = roll_over_deposit ? old.rows[0].deposit_amount : deposit_amount;

        const newContract = await client.query(
          `INSERT INTO contracts (organization_id, unit_id, tenant_id, start_date, end_date, rent_amount, deposit_amount, deposit_rolled_over)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [organization_id, old.rows[0].unit_id, old.rows[0].tenant_id, start_date, end_date, rent_amount, dep, roll_over_deposit],
        );
        const newContractId = newContract.rows[0].id;

        for (const fee of recurring_fees) {
          await client.query(
            'INSERT INTO recurring_fees (organization_id, contract_id, name, amount) VALUES ($1,$2,$3,$4)',
            [organization_id, newContractId, fee.name, fee.amount],
          );
        }

        await client.query('UPDATE contracts SET status = $1 WHERE id = $2', ['terminated', id]);
        await client.query('COMMIT');
        return reply.code(201).send({ contract_id: newContractId });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );
}
