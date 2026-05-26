import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { notify } from '../lib/notifications';

export async function invoiceRoutes(fastify: FastifyInstance) {
  // GET /invoices
  fastify.get('/invoices', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, role } = request.user;
    const { status, month } = request.query as { status?: string; month?: string };

    const conditions = ['i.organization_id = $1'];
    const params: unknown[] = [organization_id];

    if (role === 'tenant') {
      conditions.push(`i.tenant_id = $${params.length + 1}`);
      params.push(request.user.sub);
      conditions.push(`i.status != 'draft'`);
    }
    if (status) { conditions.push(`i.status = $${params.length + 1}`); params.push(status); }
    if (month) { conditions.push(`i.billing_month = $${params.length + 1}`); params.push(month); }

    const result = await pool.query(
      `SELECT i.id, i.type, i.status, i.billing_month, i.total_amount, i.published_at, i.created_at,
              u.name AS unit_name, t.name AS tenant_name
       FROM invoices i
       JOIN units u ON u.id = i.unit_id
       JOIN users t ON t.id = i.tenant_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY i.created_at DESC`,
      params,
    );
    return reply.send(result.rows);
  });

  // GET /invoices/:id
  fastify.get('/invoices/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id, role, sub } = request.user;

    const result = await pool.query(
      `SELECT i.*, u.name AS unit_name, t.name AS tenant_name
       FROM invoices i
       JOIN units u ON u.id = i.unit_id
       JOIN users t ON t.id = i.tenant_id
       WHERE i.id = $1 AND i.organization_id = $2`,
      [id, organization_id],
    );
    const invoice = result.rows[0];
    if (!invoice) return reply.code(404).send({ error: 'Not found' });
    if (role === 'tenant' && (invoice.tenant_id !== sub || invoice.status === 'draft')) {
      return reply.code(403).send({ error: 'Forbidden' });
    }

    const lineItems = await pool.query('SELECT * FROM invoice_line_items WHERE invoice_id = $1', [id]);
    const payment = await pool.query('SELECT * FROM payments WHERE invoice_id = $1', [id]);
    const receipt = await pool.query('SELECT * FROM receipts WHERE invoice_id = $1', [id]);

    return reply.send({
      ...invoice,
      line_items: lineItems.rows,
      payment: payment.rows[0] ?? null,
      receipt: receipt.rows[0] ?? null,
    });
  });

  // POST /invoices/:id/adhoc-charge — add ad-hoc charge to a draft invoice
  fastify.post(
    '/invoices/:id/adhoc-charge',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id } = request.user;

      const invoice = await pool.query(
        'SELECT status FROM invoices WHERE id = $1 AND organization_id = $2',
        [id, organization_id],
      );
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Not found' });
      if (invoice.rows[0].status !== 'draft') return reply.code(409).send({ error: 'Invoice is not a draft' });

      const schema = z.object({
        description: z.string().min(1),
        amount: z.number().positive(),
        maintenance_job_id: z.string().uuid().optional(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const item = await pool.query(
        'INSERT INTO invoice_line_items (organization_id, invoice_id, type, description, amount, maintenance_job_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
        [organization_id, id, 'adhoc_charge', parsed.data.description, parsed.data.amount, parsed.data.maintenance_job_id ?? null],
      );

      // Recalculate total
      await recalcInvoiceTotal(id);

      return reply.code(201).send(item.rows[0]);
    },
  );

  // DELETE /invoices/:id/line-items/:itemId — remove ad-hoc charge from draft
  fastify.delete(
    '/invoices/:id/line-items/:itemId',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id, itemId } = request.params as { id: string; itemId: string };
      const { organization_id } = request.user;

      const invoice = await pool.query('SELECT status FROM invoices WHERE id = $1 AND organization_id = $2', [id, organization_id]);
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Not found' });
      if (invoice.rows[0].status !== 'draft') return reply.code(409).send({ error: 'Invoice is not a draft' });

      await pool.query(
        "DELETE FROM invoice_line_items WHERE id = $1 AND invoice_id = $2 AND type = 'adhoc_charge'",
        [itemId, id],
      );
      await recalcInvoiceTotal(id);
      return reply.code(204).send();
    },
  );

  // POST /invoices/:id/publish
  fastify.post(
    '/invoices/:id/publish',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id } = request.user;

      const invoice = await pool.query(
        'SELECT * FROM invoices WHERE id = $1 AND organization_id = $2',
        [id, organization_id],
      );
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Not found' });
      if (invoice.rows[0].status !== 'draft') return reply.code(409).send({ error: 'Invoice is not a draft' });

      await pool.query(
        "UPDATE invoices SET status = 'published', published_at = now() WHERE id = $1",
        [id],
      );

      await notify(organization_id, invoice.rows[0].tenant_id, 'New Invoice Ready', 'Your invoice has been published and is ready to view.');

      return reply.send({ message: 'Invoice published' });
    },
  );

  // POST /invoices/:id/void — Owner only
  fastify.post(
    '/invoices/:id/void',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id, sub } = request.user;
      const schema = z.object({ reason: z.string().min(1) });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Reason required' });

      const invoice = await pool.query(
        'SELECT status FROM invoices WHERE id = $1 AND organization_id = $2',
        [id, organization_id],
      );
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Not found' });
      if (invoice.rows[0].status === 'void') return reply.code(409).send({ error: 'Already voided' });
      if (invoice.rows[0].status === 'paid') return reply.code(409).send({ error: 'Cannot void a paid invoice' });

      await pool.query(
        "UPDATE invoices SET status = 'void', void_reason = $1, voided_at = now(), voided_by = $2 WHERE id = $3",
        [parsed.data.reason, sub, id],
      );
      return reply.send({ message: 'Invoice voided' });
    },
  );

  // POST /invoices/generate — manually trigger monthly draft generation
  fastify.post(
    '/invoices/generate',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { organization_id } = request.user;
      const count = await generateMonthlyDrafts(organization_id);
      return reply.send({ message: `Generated ${count} draft invoice(s)` });
    },
  );
}

async function recalcInvoiceTotal(invoiceId: string) {
  await pool.query(
    `UPDATE invoices SET total_amount = (
      rent_amount + water_amount + electricity_amount + deposit_amount +
      COALESCE((SELECT SUM(amount) FROM invoice_line_items WHERE invoice_id = $1), 0)
    ) WHERE id = $1`,
    [invoiceId],
  );
}

export async function generateMonthlyDrafts(organizationId?: string): Promise<number> {
  const now = new Date();
  const billingMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const orgFilter = organizationId ? 'AND c.organization_id = $2' : '';
  const params: unknown[] = organizationId ? [billingMonth.toISOString().slice(0, 10), organizationId] : [billingMonth.toISOString().slice(0, 10)];

  // Find active contracts that don't already have a monthly invoice for this month
  const contracts = await pool.query(
    `SELECT c.id, c.organization_id, c.unit_id, c.tenant_id, c.rent_amount,
            o.water_rate, o.electricity_rate
     FROM contracts c
     JOIN organizations o ON o.id = c.organization_id
     WHERE c.status IN ('active', 'expired_month_to_month')
     AND NOT EXISTS (
       SELECT 1 FROM invoices i
       WHERE i.contract_id = c.id AND i.billing_month = $1 AND i.type = 'monthly'
     )
     ${orgFilter}`,
    params,
  );

  let count = 0;
  for (const c of contracts.rows) {
    const fees = await pool.query('SELECT name, amount FROM recurring_fees WHERE contract_id = $1', [c.id]);
    const recurringTotal = fees.rows.reduce((s: number, f: { amount: number }) => s + parseFloat(String(f.amount)), 0);
    const total = parseFloat(String(c.rent_amount)) + recurringTotal;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inv = await client.query(
        `INSERT INTO invoices (organization_id, contract_id, unit_id, tenant_id, type, status,
           billing_month, rent_amount, water_rate_snapshot, electricity_rate_snapshot, total_amount)
         VALUES ($1,$2,$3,$4,'monthly','draft',$5,$6,$7,$8,$9) RETURNING id`,
        [c.organization_id, c.id, c.unit_id, c.tenant_id, billingMonth.toISOString().slice(0, 10),
          c.rent_amount, c.water_rate, c.electricity_rate, total],
      );
      const invoiceId = inv.rows[0].id;

      for (const fee of fees.rows) {
        await client.query(
          'INSERT INTO invoice_line_items (organization_id, invoice_id, type, description, amount) VALUES ($1,$2,$3,$4,$5)',
          [c.organization_id, invoiceId, 'recurring_fee', fee.name, fee.amount],
        );
      }
      await client.query('COMMIT');
      count++;
    } catch {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
  return count;
}
