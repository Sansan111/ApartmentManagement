import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';

export async function organizationRoutes(fastify: FastifyInstance) {
  // GET /orgs/settings
  fastify.get('/orgs/settings', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id } = request.user;
    const result = await pool.query(
      'SELECT id, name, water_rate, electricity_rate, overdue_threshold_days FROM organizations WHERE id = $1',
      [organization_id],
    );
    return reply.send(result.rows[0] ?? null);
  });

  // PUT /orgs/settings — Owner only
  fastify.put(
    '/orgs/settings',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const schema = z.object({
        name: z.string().min(1).optional(),
        water_rate: z.number().min(0).optional(),
        electricity_rate: z.number().min(0).optional(),
        overdue_threshold_days: z.number().int().min(1).optional(),
      });

      const parsed = schema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
      }

      const { organization_id } = request.user;
      const updates = parsed.data;
      const fields = Object.keys(updates) as (keyof typeof updates)[];
      if (fields.length === 0) {
        return reply.code(400).send({ error: 'No fields to update' });
      }

      const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
      const values = fields.map((f) => updates[f]);

      const result = await pool.query(
        `UPDATE organizations SET ${setClause} WHERE id = $1 RETURNING id, name, water_rate, electricity_rate, overdue_threshold_days`,
        [organization_id, ...values],
      );
      return reply.send(result.rows[0]);
    },
  );
}
