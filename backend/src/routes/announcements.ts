import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { notifyMany } from '../lib/notifications';

export async function announcementRoutes(fastify: FastifyInstance) {
  // GET /announcements
  fastify.get('/announcements', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, role, sub } = request.user;

    if (role === 'tenant') {
      // Return announcements targeted at this tenant's unit/floor/building or all
      const result = await pool.query(
        `SELECT a.id, a.title, a.body, a.target_type, a.sent_at
         FROM announcements a
         WHERE a.organization_id = $1
           AND (
             a.target_type = 'all'
             OR (a.target_type = 'building' AND a.target_building_id IN (
               SELECT f.building_id FROM units u JOIN floors f ON f.id = u.floor_id
               JOIN contracts c ON c.unit_id = u.id
               WHERE c.tenant_id = $2 AND c.status IN ('active','expired_month_to_month')
             ))
             OR (a.target_type = 'floor' AND a.target_floor_id IN (
               SELECT u.floor_id FROM units u
               JOIN contracts c ON c.unit_id = u.id
               WHERE c.tenant_id = $2 AND c.status IN ('active','expired_month_to_month')
             ))
           )
         ORDER BY a.sent_at DESC`,
        [organization_id, sub],
      );
      return reply.send(result.rows);
    }

    const result = await pool.query(
      `SELECT a.*, u.name AS created_by_name FROM announcements a
       JOIN users u ON u.id = a.created_by
       WHERE a.organization_id = $1
       ORDER BY a.sent_at DESC`,
      [organization_id],
    );
    return reply.send(result.rows);
  });

  // POST /announcements — Owner or Staff
  fastify.post(
    '/announcements',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const schema = z.object({
        title: z.string().min(1),
        body: z.string().min(1),
        target_type: z.enum(['all', 'building', 'floor']),
        target_building_id: z.string().uuid().optional(),
        target_floor_id: z.string().uuid().optional(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });

      const { organization_id, sub } = request.user;
      const { title, body, target_type, target_building_id, target_floor_id } = parsed.data;

      const result = await pool.query(
        `INSERT INTO announcements (organization_id, created_by, title, body, target_type, target_building_id, target_floor_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [organization_id, sub, title, body, target_type, target_building_id ?? null, target_floor_id ?? null],
      );

      // Determine target tenant IDs and notify
      let tenantQuery: string;
      const tenantParams: unknown[] = [organization_id];

      if (target_type === 'all') {
        tenantQuery = `SELECT u.id FROM users u JOIN contracts c ON c.tenant_id = u.id
          WHERE u.organization_id = $1 AND c.status IN ('active','expired_month_to_month') AND u.role = 'tenant'`;
      } else if (target_type === 'building' && target_building_id) {
        tenantParams.push(target_building_id);
        tenantQuery = `SELECT DISTINCT u.id FROM users u JOIN contracts c ON c.tenant_id = u.id
          JOIN units un ON un.id = c.unit_id JOIN floors f ON f.id = un.floor_id
          WHERE u.organization_id = $1 AND c.status IN ('active','expired_month_to_month')
          AND f.building_id = $2`;
      } else if (target_type === 'floor' && target_floor_id) {
        tenantParams.push(target_floor_id);
        tenantQuery = `SELECT DISTINCT u.id FROM users u JOIN contracts c ON c.tenant_id = u.id
          JOIN units un ON un.id = c.unit_id
          WHERE u.organization_id = $1 AND c.status IN ('active','expired_month_to_month')
          AND un.floor_id = $2`;
      } else {
        return reply.code(400).send({ error: 'Target ID required for building/floor targeting' });
      }

      const tenants = await pool.query(tenantQuery, tenantParams);
      const tenantIds = tenants.rows.map((r: { id: string }) => r.id);
      if (tenantIds.length > 0) {
        await notifyMany(organization_id, tenantIds, title, body);
      }

      return reply.code(201).send({ ...result.rows[0], notified_count: tenantIds.length });
    },
  );
}
