import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate, requireRole } from '../middleware/authenticate';
import { hashPassword } from '../lib/password';
import { sendPasswordResetEmail } from '../lib/email';

const INVITE_TTL_DAYS = 7;

export async function staffRoutes(fastify: FastifyInstance) {
  // GET /staff — list all Staff in org (Owner only)
  fastify.get('/staff', { preHandler: [authenticate, requireRole('owner')] }, async (request, reply) => {
    const { organization_id } = request.user;
    const result = await pool.query(
      `SELECT id, name, email, is_active, created_at
       FROM users WHERE organization_id = $1 AND role = 'staff' ORDER BY name`,
      [organization_id],
    );
    return reply.send(result.rows);
  });

  // POST /staff/invite — Owner invites a Staff member by email
  fastify.post(
    '/staff/invite',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const schema = z.object({ email: z.string().email(), name: z.string().min(1) });
      const parsed = schema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

      const { email, name } = parsed.data;
      const { organization_id, sub: invited_by } = request.user;

      // Cancel any pending invite for this email in this org
      await pool.query(
        'DELETE FROM staff_invitations WHERE organization_id = $1 AND email = $2 AND accepted_at IS NULL',
        [organization_id, email],
      );

      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);

      await pool.query(
        'INSERT INTO staff_invitations (organization_id, email, name, token, invited_by, expires_at) VALUES ($1,$2,$3,$4,$5,$6)',
        [organization_id, email, name, token, invited_by, expiresAt],
      );

      const inviteUrl = `${process.env.RESET_TOKEN_BASE_URL?.replace('reset-password', 'accept-invite')}?token=${token}`;
      await sendPasswordResetEmail(email, inviteUrl);

      return reply.code(201).send({ message: 'Invitation sent', expires_at: expiresAt });
    },
  );

  // POST /staff/accept-invite — accept invitation and set password
  fastify.post('/staff/accept-invite', async (request, reply) => {
    const schema = z.object({ token: z.string(), password: z.string().min(8) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

    const { token, password } = parsed.data;

    const invite = await pool.query(
      `SELECT * FROM staff_invitations
       WHERE token = $1 AND expires_at > now() AND accepted_at IS NULL`,
      [token],
    );
    if (!invite.rows[0]) return reply.code(400).send({ error: 'Invalid or expired invitation' });

    const { organization_id, email, name } = invite.rows[0];

    // Check if user already exists (re-invite case)
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    let userId: string;

    if (existing.rows[0]) {
      userId = existing.rows[0].id;
      await pool.query(
        'UPDATE users SET password_hash = $1, is_active = true WHERE id = $2',
        [await hashPassword(password), userId],
      );
    } else {
      const userResult = await pool.query(
        'INSERT INTO users (organization_id, email, password_hash, role, name) VALUES ($1,$2,$3,$4,$5) RETURNING id',
        [organization_id, email, await hashPassword(password), 'staff', name],
      );
      userId = userResult.rows[0].id;
    }

    await pool.query('UPDATE staff_invitations SET accepted_at = now() WHERE token = $1', [token]);
    return reply.send({ message: 'Account activated. Please sign in.' });
  });

  // DELETE /staff/:id — deactivate staff (Owner only)
  fastify.delete(
    '/staff/:id',
    { preHandler: [authenticate, requireRole('owner')] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { organization_id } = request.user;

      const result = await pool.query(
        `UPDATE users SET is_active = false
         WHERE id = $1 AND organization_id = $2 AND role = 'staff'
         RETURNING id`,
        [id, organization_id],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: 'Staff member not found' });

      // Revoke all refresh tokens
      await pool.query('DELETE FROM refresh_tokens WHERE user_id = $1', [id]);
      return reply.code(204).send();
    },
  );
}
