import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { notify } from '../lib/notifications';

export async function settlementRoutes(fastify: FastifyInstance) {
  // GET /settlements/:contractId/preview — calculate settlement before confirming
  fastify.get(
    '/settlements/:contractId/preview',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { contractId } = request.params as { contractId: string };
      const { organization_id } = request.user;

      const contract = await pool.query(
        'SELECT * FROM contracts WHERE id = $1 AND organization_id = $2',
        [contractId, organization_id],
      );
      if (!contract.rows[0]) return reply.code(404).send({ error: 'Contract not found' });
      if (contract.rows[0].status === 'terminated') {
        return reply.code(409).send({ error: 'Contract already terminated' });
      }

      const unpaidInvoices = await pool.query(
        `SELECT id, total_amount, billing_month, type FROM invoices
         WHERE contract_id = $1 AND status IN ('published') AND status != 'void'`,
        [contractId],
      );
      const outstandingBalance = unpaidInvoices.rows.reduce(
        (s: number, i: { total_amount: string }) => s + parseFloat(i.total_amount), 0,
      );

      return reply.send({
        deposit_amount: parseFloat(contract.rows[0].deposit_amount),
        outstanding_invoices: unpaidInvoices.rows,
        outstanding_balance: outstandingBalance,
      });
    },
  );

  // POST /settlements — confirm move-out and finalize settlement
  fastify.post(
    '/settlements',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const schema = z.object({
        contract_id: z.string().uuid(),
        deductions: z.array(z.object({
          description: z.string().min(1),
          amount: z.number().positive(),
          maintenance_job_id: z.string().uuid().optional(),
        })).default([]),
        move_out_water_reading: z.number().min(0).optional(),
        move_out_electricity_reading: z.number().min(0).optional(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });

      const { organization_id, sub } = request.user;
      const { contract_id, deductions, move_out_water_reading, move_out_electricity_reading } = parsed.data;

      const contract = await pool.query(
        'SELECT * FROM contracts WHERE id = $1 AND organization_id = $2',
        [contract_id, organization_id],
      );
      if (!contract.rows[0]) return reply.code(404).send({ error: 'Contract not found' });
      if (contract.rows[0].status === 'terminated') return reply.code(409).send({ error: 'Already terminated' });

      const unpaid = await pool.query(
        `SELECT COALESCE(SUM(total_amount),0) AS total
         FROM invoices WHERE contract_id = $1 AND status = 'published'`,
        [contract_id],
      );
      const outstandingBalance = parseFloat(unpaid.rows[0].total);
      const depositAmount = parseFloat(contract.rows[0].deposit_amount);
      const totalDeductions = deductions.reduce((s, d) => s + d.amount, 0);
      const returnAmount = depositAmount - totalDeductions - outstandingBalance;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const settlementResult = await client.query(
          `INSERT INTO settlements
             (organization_id, contract_id, deposit_amount, total_deductions, outstanding_balance,
              return_amount, confirmed_by, confirmed_at, move_out_water_reading, move_out_electricity_reading)
           VALUES ($1,$2,$3,$4,$5,$6,$7,now(),$8,$9) RETURNING id`,
          [organization_id, contract_id, depositAmount, totalDeductions, outstandingBalance,
            returnAmount, sub, move_out_water_reading ?? null, move_out_electricity_reading ?? null],
        );
        const settlementId = settlementResult.rows[0].id;

        for (const d of deductions) {
          await client.query(
            'INSERT INTO settlement_deductions (organization_id, settlement_id, description, amount, maintenance_job_id) VALUES ($1,$2,$3,$4,$5)',
            [organization_id, settlementId, d.description, d.amount, d.maintenance_job_id ?? null],
          );
        }

        // Terminate contract + free unit
        await client.query(`UPDATE contracts SET status='terminated' WHERE id=$1`, [contract_id]);
        await client.query(`UPDATE units SET status='vacant' WHERE id=$1`, [contract.rows[0].unit_id]);

        await client.query('COMMIT');

        const refund = returnAmount >= 0
          ? `THB ${returnAmount.toFixed(2)} will be returned to you.`
          : `You owe an additional THB ${Math.abs(returnAmount).toFixed(2)}.`;
        await notify(organization_id, contract.rows[0].tenant_id, 'Move-out Settlement',
          `Your settlement has been confirmed. ${refund}`);

        return reply.code(201).send({
          settlement_id: settlementId,
          deposit_amount: depositAmount,
          total_deductions: totalDeductions,
          outstanding_balance: outstandingBalance,
          return_amount: returnAmount,
        });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );

  // GET /settlements/:contractId
  fastify.get(
    '/settlements/:contractId',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { contractId } = request.params as { contractId: string };
      const { organization_id } = request.user;

      const settlement = await pool.query(
        'SELECT * FROM settlements WHERE contract_id = $1 AND organization_id = $2',
        [contractId, organization_id],
      );
      if (!settlement.rows[0]) return reply.code(404).send({ error: 'Not found' });

      const deductions = await pool.query(
        'SELECT * FROM settlement_deductions WHERE settlement_id = $1',
        [settlement.rows[0].id],
      );
      return reply.send({ ...settlement.rows[0], deductions: deductions.rows });
    },
  );
}
