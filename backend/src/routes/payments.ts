import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { notify } from '../lib/notifications';
import { generateReceiptPdf } from '../lib/receipt';

export async function paymentRoutes(fastify: FastifyInstance) {
  // GET /payments — list pending verifications (admin) or own payments (tenant)
  fastify.get('/payments', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, role, sub } = request.user;
    const { status } = request.query as { status?: string };

    const conditions = ['p.organization_id = $1'];
    const params: unknown[] = [organization_id];

    if (role === 'tenant') {
      conditions.push(`i.tenant_id = $${params.length + 1}`);
      params.push(sub);
    }
    if (status) { conditions.push(`p.status = $${params.length + 1}`); params.push(status); }

    const result = await pool.query(
      `SELECT p.*, i.total_amount AS invoice_total, i.billing_month, u.name AS unit_name, t.name AS tenant_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN units u ON u.id = i.unit_id
       JOIN users t ON t.id = i.tenant_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.created_at DESC`,
      params,
    );
    return reply.send(result.rows);
  });

  // POST /payments/bank-transfer — tenant uploads a transfer slip
  fastify.post(
    '/payments/bank-transfer',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const data = await (request as any).file();
      if (!data) return reply.code(400).send({ error: 'File required' });

      const invoiceId = data.fields?.invoice_id?.value as string;
      if (!invoiceId) return reply.code(400).send({ error: 'invoice_id required' });

      const { organization_id, sub } = request.user;

      const invoice = await pool.query(
        `SELECT * FROM invoices WHERE id = $1 AND organization_id = $2 AND tenant_id = $3 AND status = 'published'`,
        [invoiceId, organization_id, sub],
      );
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Published invoice not found' });

      const existing = await pool.query('SELECT id FROM payments WHERE invoice_id = $1', [invoiceId]);
      if (existing.rows[0]) return reply.code(409).send({ error: 'Payment already submitted' });

      // Save file
      const uploadsDir = path.join(process.cwd(), 'uploads');
      if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
      const filename = `slip-${crypto.randomBytes(8).toString('hex')}${path.extname(data.filename)}`;
      const filepath = path.join(uploadsDir, filename);
      await fs.promises.writeFile(filepath, await data.toBuffer());
      const slipUrl = `/uploads/${filename}`;

      await pool.query(
        `INSERT INTO payments (organization_id, invoice_id, method, status, transfer_slip_url, amount, submitted_by)
         VALUES ($1,$2,'bank_transfer','pending_verification',$3,$4,$5)`,
        [organization_id, invoiceId, slipUrl, invoice.rows[0].total_amount, sub],
      );

      // Notify admins — find all owners/staff in org
      const admins = await pool.query(
        `SELECT id FROM users WHERE organization_id = $1 AND role IN ('owner','staff') AND is_active = true`,
        [organization_id],
      );
      for (const admin of admins.rows) {
        await notify(organization_id, admin.id, 'Transfer Slip Received', 'A tenant has uploaded a transfer slip for verification.');
      }

      return reply.code(201).send({ message: 'Transfer slip submitted', slip_url: slipUrl });
    },
  );

  // POST /payments/:id/approve — Owner or Staff approves a payment
  fastify.post(
    '/payments/:id/approve',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id, sub } = request.user;

      const payment = await pool.query(
        `SELECT p.*, i.tenant_id, i.organization_id AS inv_org, i.total_amount,
                u.name AS unit_name, t.name AS tenant_name, o.name AS org_name,
                i.billing_month
         FROM payments p
         JOIN invoices i ON i.id = p.invoice_id
         JOIN units u ON u.id = i.unit_id
         JOIN users t ON t.id = i.tenant_id
         JOIN organizations o ON o.id = p.organization_id
         WHERE p.id = $1 AND p.organization_id = $2`,
        [id, organization_id],
      );
      if (!payment.rows[0]) return reply.code(404).send({ error: 'Not found' });
      if (payment.rows[0].status !== 'pending_verification') {
        return reply.code(409).send({ error: 'Payment is not pending verification' });
      }

      const p = payment.rows[0];

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        await client.query(
          `UPDATE payments SET status='paid', approved_by=$1, approved_at=now() WHERE id=$2`,
          [sub, id],
        );
        await client.query(`UPDATE invoices SET status='paid' WHERE id=$1`, [p.invoice_id]);

        // Generate receipt PDF
        const billingPeriod = p.billing_month
          ? new Date(p.billing_month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
          : 'Move-in';
        const pdfPath = await generateReceiptPdf({
          receiptId: `RCP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          organizationName: p.org_name,
          tenantName: p.tenant_name,
          unitName: p.unit_name,
          invoiceId: p.invoice_id,
          billingPeriod,
          totalAmount: parseFloat(p.total_amount),
          paymentMethod: p.method,
          paidAt: new Date().toLocaleDateString('en-GB'),
        });

        const receiptResult = await client.query(
          'INSERT INTO receipts (organization_id, payment_id, invoice_id, pdf_path) VALUES ($1,$2,$3,$4) RETURNING id',
          [organization_id, id, p.invoice_id, pdfPath],
        );

        await client.query('COMMIT');

        await notify(organization_id, p.tenant_id, 'Payment Approved', 'Your payment has been approved. Your receipt is ready.', {
          receipt_id: receiptResult.rows[0].id,
        });

        return reply.send({ message: 'Payment approved', receipt_path: pdfPath });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );

  // POST /payments/:id/reject — Owner or Staff rejects a payment
  fastify.post(
    '/payments/:id/reject',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id, sub } = request.user;
      const schema = z.object({ reason: z.string().min(1).optional() });
      const parsed = schema.safeParse(request.body);

      const payment = await pool.query(
        'SELECT p.*, i.tenant_id FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1 AND p.organization_id = $2',
        [id, organization_id],
      );
      if (!payment.rows[0]) return reply.code(404).send({ error: 'Not found' });
      if (payment.rows[0].status !== 'pending_verification') {
        return reply.code(409).send({ error: 'Payment is not pending verification' });
      }

      const reason = parsed.success ? parsed.data.reason ?? '' : '';
      await pool.query(
        `UPDATE payments SET status='rejected', rejected_by=$1, rejected_at=now(), rejected_reason=$2 WHERE id=$3`,
        [sub, reason, id],
      );
      // Invoice goes back to published/unpaid
      await pool.query(`UPDATE invoices SET status='published' WHERE id=$1`, [payment.rows[0].invoice_id]);

      await notify(organization_id, payment.rows[0].tenant_id, 'Payment Rejected',
        reason ? `Your transfer slip was rejected: ${reason}` : 'Your transfer slip was rejected. Please resubmit.');

      return reply.send({ message: 'Payment rejected' });
    },
  );

  // POST /payments/cash — admin marks invoice as paid by cash
  fastify.post(
    '/payments/cash',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const schema = z.object({
        invoice_id: z.string().uuid(),
        note: z.string().optional(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const { organization_id, sub } = request.user;
      const { invoice_id, note } = parsed.data;

      const invoice = await pool.query(
        `SELECT i.*, u.name AS unit_name, t.name AS tenant_name, o.name AS org_name
         FROM invoices i
         JOIN units u ON u.id = i.unit_id
         JOIN users t ON t.id = i.tenant_id
         JOIN organizations o ON o.id = i.organization_id
         WHERE i.id = $1 AND i.organization_id = $2 AND i.status = 'published'`,
        [invoice_id, organization_id],
      );
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Published invoice not found' });

      const existing = await pool.query('SELECT id FROM payments WHERE invoice_id = $1', [invoice_id]);
      if (existing.rows[0]) return reply.code(409).send({ error: 'Payment already exists' });

      const inv = invoice.rows[0];
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const payResult = await client.query(
          `INSERT INTO payments (organization_id, invoice_id, method, status, note, amount, submitted_by, approved_by, approved_at)
           VALUES ($1,$2,'cash','paid',$3,$4,$5,$5,now()) RETURNING id`,
          [organization_id, invoice_id, note ?? null, inv.total_amount, sub],
        );
        const paymentId = payResult.rows[0].id;

        await client.query(`UPDATE invoices SET status='paid' WHERE id=$1`, [invoice_id]);

        const billingPeriod = inv.billing_month
          ? new Date(inv.billing_month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
          : 'Move-in';
        const pdfPath = await generateReceiptPdf({
          receiptId: `RCP-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          organizationName: inv.org_name,
          tenantName: inv.tenant_name,
          unitName: inv.unit_name,
          invoiceId: invoice_id,
          billingPeriod,
          totalAmount: parseFloat(inv.total_amount),
          paymentMethod: 'cash',
          paidAt: new Date().toLocaleDateString('en-GB'),
        });

        await client.query(
          'INSERT INTO receipts (organization_id, payment_id, invoice_id, pdf_path) VALUES ($1,$2,$3,$4)',
          [organization_id, paymentId, invoice_id, pdfPath],
        );

        await client.query('COMMIT');

        await notify(organization_id, inv.tenant_id, 'Payment Confirmed', 'Your cash payment has been recorded. Your receipt is ready.');

        return reply.code(201).send({ message: 'Payment recorded', receipt_path: pdfPath });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );
}
