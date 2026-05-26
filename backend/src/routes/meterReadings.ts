import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';

export async function meterReadingRoutes(fastify: FastifyInstance) {
  // GET /meter-readings/pending — units needing readings for draft invoices this month
  fastify.get(
    '/meter-readings/pending',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { organization_id } = request.user;
      const result = await pool.query(
        `SELECT i.id AS invoice_id, u.id AS unit_id, u.name AS unit_name,
                c.id AS contract_id,
                i.water_reading_curr, i.electricity_reading_curr,
                i.water_reading_prev, i.electricity_reading_prev,
                i.water_rate_snapshot, i.electricity_rate_snapshot,
                t.name AS tenant_name
         FROM invoices i
         JOIN units u ON u.id = i.unit_id
         JOIN contracts c ON c.id = i.contract_id
         JOIN users t ON t.id = i.tenant_id
         WHERE i.organization_id = $1
           AND i.type = 'monthly'
           AND i.status = 'draft'
           AND (i.water_reading_curr IS NULL OR i.electricity_reading_curr IS NULL)
         ORDER BY u.name`,
        [organization_id],
      );
      return reply.send(result.rows);
    },
  );

  // POST /meter-readings — enter a reading and update the invoice
  fastify.post(
    '/meter-readings',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const schema = z.object({
        invoice_id: z.string().uuid(),
        type: z.enum(['water', 'electricity']),
        reading: z.number().min(0),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });

      const { invoice_id, type, reading } = parsed.data;
      const { organization_id, sub } = request.user;

      const invoice = await pool.query(
        'SELECT * FROM invoices WHERE id = $1 AND organization_id = $2 AND status = $3',
        [invoice_id, organization_id, 'draft'],
      );
      if (!invoice.rows[0]) return reply.code(404).send({ error: 'Draft invoice not found' });
      const inv = invoice.rows[0];

      // Fetch previous reading for this unit
      const prevResult = await pool.query(
        `SELECT reading FROM meter_readings
         WHERE unit_id = $1 AND type = $2
         ORDER BY created_at DESC LIMIT 1`,
        [inv.unit_id, type],
      );
      const prev = prevResult.rows[0] ? parseFloat(prevResult.rows[0].reading) : 0;
      const delta = Math.max(0, reading - prev);
      const rate = type === 'water' ? parseFloat(inv.water_rate_snapshot ?? '0') : parseFloat(inv.electricity_rate_snapshot ?? '0');
      const charge = parseFloat((delta * rate).toFixed(2));

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Store the meter reading record
        await client.query(
          'INSERT INTO meter_readings (organization_id, unit_id, contract_id, type, reading, read_by) VALUES ($1,$2,$3,$4,$5,$6)',
          [organization_id, inv.unit_id, inv.contract_id, type, reading, sub],
        );

        // Update invoice fields
        if (type === 'water') {
          await client.query(
            `UPDATE invoices SET
               water_reading_prev = $1, water_reading_curr = $2, water_delta = $3, water_amount = $4
             WHERE id = $5`,
            [prev, reading, delta, charge, invoice_id],
          );
        } else {
          await client.query(
            `UPDATE invoices SET
               electricity_reading_prev = $1, electricity_reading_curr = $2, electricity_delta = $3, electricity_amount = $4
             WHERE id = $5`,
            [prev, reading, delta, charge, invoice_id],
          );
        }

        // Recalculate total
        await client.query(
          `UPDATE invoices SET total_amount = (
             rent_amount + water_amount + electricity_amount + deposit_amount +
             COALESCE((SELECT SUM(amount) FROM invoice_line_items WHERE invoice_id = $1), 0)
           ) WHERE id = $1`,
          [invoice_id],
        );

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      return reply.send({
        previous_reading: prev,
        current_reading: reading,
        delta,
        rate,
        charge,
      });
    },
  );
}
