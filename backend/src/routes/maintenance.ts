import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { notify } from '../lib/notifications';

export async function maintenanceRoutes(fastify: FastifyInstance) {
  // GET /maintenance
  fastify.get('/maintenance', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, role, sub } = request.user;
    const { status } = request.query as { status?: string };

    const conditions = ['j.organization_id = $1'];
    const params: unknown[] = [organization_id];

    if (role === 'tenant') {
      conditions.push(`j.reported_by = $${params.length + 1}`);
      params.push(sub);
    }
    if (status) { conditions.push(`j.status = $${params.length + 1}`); params.push(status); }

    const result = await pool.query(
      `SELECT j.*, u.name AS unit_name
       FROM maintenance_jobs j
       LEFT JOIN units u ON u.id = j.unit_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY j.created_at DESC`,
      params,
    );
    return reply.send(result.rows);
  });

  // POST /maintenance
  fastify.post('/maintenance', { preHandler: [authenticate] }, async (request, reply) => {
    const schema = z.object({
      unit_id: z.string().uuid().optional(),
      common_area_name: z.string().min(1).optional(),
      description: z.string().min(1),
    }).refine((d) => d.unit_id || d.common_area_name, { message: 'unit_id or common_area_name required' });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });

    const { organization_id, sub, role } = request.user;

    // Tenants can only report for their own unit
    if (role === 'tenant') {
      if (!parsed.data.unit_id) return reply.code(403).send({ error: 'Tenants must specify their unit' });
      const contract = await pool.query(
        `SELECT id FROM contracts WHERE unit_id = $1 AND tenant_id = $2 AND status IN ('active','expired_month_to_month')`,
        [parsed.data.unit_id, sub],
      );
      if (!contract.rows[0]) return reply.code(403).send({ error: 'Not your unit' });
    }

    const result = await pool.query(
      `INSERT INTO maintenance_jobs (organization_id, unit_id, common_area_name, description, reported_by, reporter_role)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [organization_id, parsed.data.unit_id ?? null, parsed.data.common_area_name ?? null,
        parsed.data.description, sub, role],
    );
    return reply.code(201).send(result.rows[0]);
  });

  // GET /maintenance/:id
  fastify.get('/maintenance/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id } = request.user;

    const job = await pool.query(
      `SELECT j.*, u.name AS unit_name, r.name AS reporter_name
       FROM maintenance_jobs j
       LEFT JOIN units u ON u.id = j.unit_id
       LEFT JOIN users r ON r.id = j.reported_by
       WHERE j.id = $1 AND j.organization_id = $2`,
      [id, organization_id],
    );
    if (!job.rows[0]) return reply.code(404).send({ error: 'Not found' });

    const photos = await pool.query('SELECT * FROM maintenance_photos WHERE job_id = $1', [id]);
    const parts = await pool.query('SELECT * FROM maintenance_parts WHERE job_id = $1', [id]);

    return reply.send({ ...job.rows[0], photos: photos.rows, parts: parts.rows });
  });

  // PATCH /maintenance/:id/status
  fastify.patch(
    '/maintenance/:id/status',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id } = request.user;
      const schema = z.object({ status: z.enum(['open', 'in_progress', 'resolved']) });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const job = await pool.query(
        'SELECT * FROM maintenance_jobs WHERE id = $1 AND organization_id = $2',
        [id, organization_id],
      );
      if (!job.rows[0]) return reply.code(404).send({ error: 'Not found' });

      const resolvedAt = parsed.data.status === 'resolved' ? 'now()' : 'NULL';
      const result = await pool.query(
        `UPDATE maintenance_jobs SET status=$1, resolved_at=${resolvedAt} WHERE id=$2 RETURNING *`,
        [parsed.data.status, id],
      );

      if (job.rows[0].reported_by && job.rows[0].reporter_role === 'tenant') {
        await notify(organization_id, job.rows[0].reported_by, 'Maintenance Update',
          `Your maintenance request is now: ${parsed.data.status.replace('_', ' ')}`);
      }

      return reply.send(result.rows[0]);
    },
  );

  // POST /maintenance/:id/parts
  fastify.post(
    '/maintenance/:id/parts',
    { preHandler: [authenticate, requireRole('owner', 'staff')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id } = request.user;
      const schema = z.object({
        name: z.string().min(1),
        quantity: z.number().positive(),
        unit_cost: z.number().positive(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const job = await pool.query('SELECT id FROM maintenance_jobs WHERE id = $1 AND organization_id = $2', [id, organization_id]);
      if (!job.rows[0]) return reply.code(404).send({ error: 'Not found' });

      const part = await pool.query(
        'INSERT INTO maintenance_parts (organization_id, job_id, name, quantity, unit_cost) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [organization_id, id, parsed.data.name, parsed.data.quantity, parsed.data.unit_cost],
      );

      // Recalculate total cost
      await pool.query(
        'UPDATE maintenance_jobs SET total_cost = (SELECT COALESCE(SUM(quantity*unit_cost),0) FROM maintenance_parts WHERE job_id=$1) WHERE id=$1',
        [id],
      );

      return reply.code(201).send(part.rows[0]);
    },
  );

  // POST /maintenance/:id/photos — upload photo
  fastify.post(
    '/maintenance/:id/photos',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id } = request.user;
      const data = await (request as any).file();
      if (!data) return reply.code(400).send({ error: 'File required' });

      const uploadsDir = path.join(process.cwd(), 'uploads');
      if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
      const filename = `maint-${crypto.randomBytes(8).toString('hex')}${path.extname(data.filename)}`;
      await fs.promises.writeFile(path.join(uploadsDir, filename), await data.toBuffer());
      const url = `/uploads/${filename}`;

      await pool.query(
        'INSERT INTO maintenance_photos (organization_id, job_id, url) VALUES ($1,$2,$3)',
        [organization_id, id, url],
      );
      return reply.code(201).send({ url });
    },
  );
}
