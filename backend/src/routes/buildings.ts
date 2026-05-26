import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';

export async function buildingRoutes(fastify: FastifyInstance) {
  // GET /buildings
  fastify.get('/buildings', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id } = request.user;
    const result = await pool.query(
      `SELECT b.id, b.name, b.created_at,
        COUNT(DISTINCT f.id) AS floor_count,
        COUNT(DISTINCT u.id) AS unit_count,
        COUNT(DISTINCT u.id) FILTER (WHERE u.status = 'occupied') AS occupied_count
       FROM buildings b
       LEFT JOIN floors f ON f.building_id = b.id
       LEFT JOIN units u ON u.floor_id = f.id
       WHERE b.organization_id = $1
       GROUP BY b.id
       ORDER BY b.name`,
      [organization_id],
    );
    return reply.send(result.rows);
  });

  // POST /buildings — Owner only
  fastify.post('/buildings', { preHandler: [authenticate, requireRole('owner')] }, async (request, reply) => {
    const schema = z.object({ name: z.string().min(1) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

    const { organization_id } = request.user;
    const result = await pool.query(
      'INSERT INTO buildings (organization_id, name) VALUES ($1, $2) RETURNING *',
      [organization_id, parsed.data.name],
    );
    return reply.code(201).send(result.rows[0]);
  });

  // GET /buildings/:id — with floors + units
  fastify.get('/buildings/:id', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id } = request.user;

    const building = await pool.query(
      'SELECT * FROM buildings WHERE id = $1 AND organization_id = $2',
      [id, organization_id],
    );
    if (!building.rows[0]) return reply.code(404).send({ error: 'Not found' });

    const floors = await pool.query(
      `SELECT f.id, f.floor_number, f.created_at,
        json_agg(json_build_object(
          'id', u.id, 'name', u.name, 'base_price', u.base_price, 'status', u.status
        ) ORDER BY u.name) FILTER (WHERE u.id IS NOT NULL) AS units
       FROM floors f
       LEFT JOIN units u ON u.floor_id = f.id
       WHERE f.building_id = $1
       GROUP BY f.id
       ORDER BY f.floor_number`,
      [id],
    );

    return reply.send({ ...building.rows[0], floors: floors.rows });
  });

  // PUT /buildings/:id — Owner only
  fastify.put('/buildings/:id', { preHandler: [authenticate, requireRole('owner')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id } = request.user;
    const schema = z.object({ name: z.string().min(1) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

    const result = await pool.query(
      'UPDATE buildings SET name = $1 WHERE id = $2 AND organization_id = $3 RETURNING *',
      [parsed.data.name, id, organization_id],
    );
    if (!result.rows[0]) return reply.code(404).send({ error: 'Not found' });
    return reply.send(result.rows[0]);
  });

  // POST /buildings/auto-generate — auto-generate floors + units — Owner only
  fastify.post(
    '/buildings/auto-generate',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const schema = z.object({
        building_name: z.string().min(1),
        floor_count: z.number().int().min(1).max(100),
        units_per_floor: z.number().int().min(1).max(100),
        base_price: z.number().min(0).default(0),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });

      const { organization_id } = request.user;
      const { building_name, floor_count, units_per_floor, base_price } = parsed.data;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const buildingResult = await client.query(
          'INSERT INTO buildings (organization_id, name) VALUES ($1, $2) RETURNING id',
          [organization_id, building_name],
        );
        const buildingId = buildingResult.rows[0].id;

        for (let floor = 1; floor <= floor_count; floor++) {
          const floorResult = await client.query(
            'INSERT INTO floors (organization_id, building_id, floor_number) VALUES ($1, $2, $3) RETURNING id',
            [organization_id, buildingId, floor],
          );
          const floorId = floorResult.rows[0].id;

          for (let unit = 1; unit <= units_per_floor; unit++) {
            const unitNumber = floor * 100 + unit;
            await client.query(
              'INSERT INTO units (organization_id, floor_id, name, base_price) VALUES ($1, $2, $3, $4)',
              [organization_id, floorId, String(unitNumber), base_price],
            );
          }
        }

        await client.query('COMMIT');
        return reply.code(201).send({
          message: `Created building "${building_name}" with ${floor_count} floors × ${units_per_floor} units`,
          building_id: buildingId,
        });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  );

  // GET /units — list units, optionally filtered by status
  fastify.get('/units', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id } = request.user;
    const { status } = request.query as { status?: string };

    const conditions = ['u.organization_id = $1'];
    const params: unknown[] = [organization_id];
    if (status) { conditions.push(`u.status = $${params.length + 1}`); params.push(status); }

    const result = await pool.query(
      `SELECT u.id, u.name, u.base_price, u.status,
              f.id AS floor_id, f.floor_number,
              b.id AS building_id, b.name AS building_name
       FROM units u
       JOIN floors f ON f.id = u.floor_id
       JOIN buildings b ON b.id = f.building_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY b.name, f.floor_number, u.name`,
      params,
    );
    return reply.send(result.rows);
  });

  // DELETE /buildings/:id — Owner only, only if all units vacant
  fastify.delete('/buildings/:id', { preHandler: [authenticate, requireRole('owner')] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id } = request.user;

    const occupied = await pool.query(
      `SELECT COUNT(*) FROM units u
       JOIN floors f ON f.id = u.floor_id
       WHERE f.building_id = $1 AND u.status = 'occupied'`,
      [id],
    );
    if (parseInt(occupied.rows[0].count) > 0) {
      return reply.code(409).send({ error: 'Cannot delete building with occupied units' });
    }

    await pool.query('DELETE FROM buildings WHERE id = $1 AND organization_id = $2', [id, organization_id]);
    return reply.code(204).send();
  });

  // PUT /buildings/:buildingId/units/:unitId — edit unit name/price — Owner only
  fastify.put(
    '/buildings/:buildingId/units/:unitId',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { unitId } = request.params as { buildingId: string; unitId: string };
      const { organization_id } = request.user;
      const schema = z.object({
        name: z.string().min(1).optional(),
        base_price: z.number().min(0).optional(),
      });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const fields = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
      if (!fields.length) return reply.code(400).send({ error: 'No fields to update' });

      const setClause = fields.map(([k], i) => `${k} = $${i + 3}`).join(', ');
      const result = await pool.query(
        `UPDATE units SET ${setClause} WHERE id = $1 AND organization_id = $2 RETURNING *`,
        [unitId, organization_id, ...fields.map(([, v]) => v)],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: 'Unit not found' });
      return reply.send(result.rows[0]);
    },
  );

  // DELETE /buildings/:buildingId/units/:unitId — Owner only, vacant only
  fastify.delete(
    '/buildings/:buildingId/units/:unitId',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { unitId } = request.params as { buildingId: string; unitId: string };
      const { organization_id } = request.user;

      const unit = await pool.query(
        'SELECT status FROM units WHERE id = $1 AND organization_id = $2',
        [unitId, organization_id],
      );
      if (!unit.rows[0]) return reply.code(404).send({ error: 'Unit not found' });
      if (unit.rows[0].status !== 'vacant') {
        return reply.code(409).send({ error: 'Cannot delete an occupied unit' });
      }

      await pool.query('DELETE FROM units WHERE id = $1', [unitId]);
      return reply.code(204).send();
    },
  );
}
