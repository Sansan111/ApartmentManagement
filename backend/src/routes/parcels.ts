import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { notify } from '../lib/notifications';

export async function parcelRoutes(fastify: FastifyInstance) {
  // GET /parcels
  fastify.get('/parcels', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, role, sub } = request.user;
    const { status } = request.query as { status?: string };

    const conditions = ['p.organization_id = $1'];
    const params: unknown[] = [organization_id];

    if (role === 'tenant') {
      conditions.push(`p.tenant_id = $${params.length + 1}`);
      params.push(sub);
    }
    if (status) { conditions.push(`p.status = $${params.length + 1}`); params.push(status); }

    const result = await pool.query(
      `SELECT p.*, u.name AS unit_name, t.name AS tenant_name
       FROM parcels p
       JOIN units u ON u.id = p.unit_id
       JOIN users t ON t.id = p.tenant_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.created_at DESC`,
      params,
    );
    return reply.send(result.rows);
  });

  // POST /parcels — Staff logs a parcel arrival
  fastify.post(
    '/parcels',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const data = await (request as any).file?.();

      // Support both multipart and JSON
      let body: Record<string, string>;
      let photoUrl: string | null = null;

      if (data) {
        body = Object.fromEntries(Object.entries(data.fields ?? {}).map(([k, v]: [string, any]) => [k, v.value]));
        const uploadsDir = path.join(process.cwd(), 'uploads');
        if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
        const filename = `parcel-${crypto.randomBytes(8).toString('hex')}${path.extname(data.filename)}`;
        await fs.promises.writeFile(path.join(uploadsDir, filename), await data.toBuffer());
        photoUrl = `/uploads/${filename}`;
      } else {
        body = request.body as Record<string, string>;
      }

      const schema = z.object({
        unit_id: z.string().uuid(),
        note: z.string().optional(),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const { organization_id, sub } = request.user;

      // Find the active tenant for this unit
      const contract = await pool.query(
        `SELECT tenant_id FROM contracts WHERE unit_id = $1 AND status IN ('active','expired_month_to_month')`,
        [parsed.data.unit_id],
      );
      if (!contract.rows[0]) return reply.code(404).send({ error: 'No active tenant for this unit' });
      const tenantId = contract.rows[0].tenant_id;

      const parcel = await pool.query(
        `INSERT INTO parcels (organization_id, unit_id, tenant_id, logged_by, photo_url, note)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [organization_id, parsed.data.unit_id, tenantId, sub, photoUrl, parsed.data.note ?? null],
      );

      await notify(organization_id, tenantId, 'Parcel Arrived', 'A parcel is waiting for you at reception.' +
        (parsed.data.note ? ` Note: ${parsed.data.note}` : ''));

      return reply.code(201).send(parcel.rows[0]);
    },
  );

  // POST /parcels/:id/collect — Staff marks parcel as collected
  fastify.post(
    '/parcels/:id/collect',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id, sub } = request.user;

      const result = await pool.query(
        `UPDATE parcels SET status='collected', collected_by=$1, collected_at=now()
         WHERE id=$2 AND organization_id=$3 AND status='awaiting_pickup' RETURNING *`,
        [sub, id, organization_id],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: 'Parcel not found or already collected' });
      return reply.send(result.rows[0]);
    },
  );
}
