import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool, withClient } from '../db/client';
import { signAccessToken } from '../lib/jwt';
import { hashPassword, verifyPassword } from '../lib/password';
import { sendPasswordResetEmail } from '../lib/email';
import { authenticate } from '../middleware/authenticate';

const REFRESH_TOKEN_TTL_DAYS = 7;
const RESET_TOKEN_TTL_MINUTES = 60;

function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

async function issueRefreshToken(userId: string): Promise<string> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await pool.query(
    'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
    [userId, token, expiresAt],
  );
  return token;
}

async function revokeRefreshToken(token: string): Promise<void> {
  await pool.query('DELETE FROM refresh_tokens WHERE token = $1', [token]);
}

async function revokeAllRefreshTokens(userId: string): Promise<void> {
  await pool.query('DELETE FROM refresh_tokens WHERE user_id = $1', [userId]);
}

export async function authRoutes(fastify: FastifyInstance) {
  // POST /auth/register — creates Organization + Owner
  fastify.post('/auth/register', async (request, reply) => {
    const schema = z.object({
      name: z.string().min(1),
      email: z.string().email(),
      password: z.string().min(8),
      organization_name: z.string().min(1),
      registration_key: z.string().min(1),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const { name, email, password, organization_name, registration_key } = parsed.data;

    const validKey = process.env.REGISTRATION_KEY;
    if (!validKey || registration_key !== validKey) {
      return reply.code(403).send({ error: 'Invalid registration key' });
    }

    return withClient(async (client) => {
      const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
      if (existing.rows.length > 0) {
        return reply.code(409).send({ error: 'Email already registered' });
      }

      const passwordHash = await hashPassword(password);

      await client.query('BEGIN');
      let userId: string;
      let organizationId: string;
      try {
        const orgResult = await client.query(
          'INSERT INTO organizations (name) VALUES ($1) RETURNING id',
          [organization_name],
        );
        organizationId = orgResult.rows[0].id;

        const userResult = await client.query(
          'INSERT INTO users (organization_id, email, password_hash, role, name) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [organizationId, email, passwordHash, 'owner', name],
        );
        userId = userResult.rows[0].id;

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }

      const accessToken = signAccessToken({ sub: userId, organization_id: organizationId, role: 'owner' });
      const refreshToken = await issueRefreshToken(userId);

      return reply.code(201).send({
        access_token: accessToken,
        refresh_token: refreshToken,
        user: { id: userId, name, email, role: 'owner', organization_id: organizationId },
      });
    });
  });

  // POST /auth/login
  fastify.post('/auth/login', async (request, reply) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string(),
      portal: z.enum(['web', 'mobile']).default('web'),
    });

    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }
    const { email, password, portal } = parsed.data;

    const result = await pool.query(
      'SELECT id, organization_id, name, role, password_hash, is_active FROM users WHERE email = $1',
      [email],
    );
    const user = result.rows[0];

    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return reply.code(401).send({ error: 'Invalid email or password' });
    }
    if (!user.is_active) {
      return reply.code(403).send({ error: 'Account is inactive' });
    }
    // Tenants belong in the mobile app, not the web dashboard
    if (portal === 'web' && user.role === 'tenant') {
      return reply.code(403).send({ error: 'Tenant accounts must use the mobile app' });
    }

    const accessToken = signAccessToken({
      sub: user.id,
      organization_id: user.organization_id,
      role: user.role,
    });
    const refreshToken = await issueRefreshToken(user.id);

    return reply.send({
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email,
        role: user.role,
        organization_id: user.organization_id,
      },
    });
  });

  // POST /auth/refresh — exchange refresh token for new access token (token rotation)
  fastify.post('/auth/refresh', async (request, reply) => {
    const schema = z.object({ refresh_token: z.string() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'refresh_token required' });
    }

    const { refresh_token } = parsed.data;

    const result = await pool.query(
      `SELECT rt.user_id, u.organization_id, u.role, u.is_active
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token = $1 AND rt.expires_at > now()`,
      [refresh_token],
    );

    if (result.rows.length === 0) {
      return reply.code(401).send({ error: 'Invalid or expired refresh token' });
    }

    const { user_id, organization_id, role, is_active } = result.rows[0];
    if (!is_active) {
      return reply.code(403).send({ error: 'Account is inactive' });
    }

    // Rotate: revoke old, issue new
    await revokeRefreshToken(refresh_token);
    const newRefreshToken = await issueRefreshToken(user_id);
    const accessToken = signAccessToken({ sub: user_id, organization_id, role });

    return reply.send({ access_token: accessToken, refresh_token: newRefreshToken });
  });

  // POST /auth/logout
  fastify.post('/auth/logout', { preHandler: [authenticate] }, async (request, reply) => {
    const schema = z.object({ refresh_token: z.string() });
    const parsed = schema.safeParse(request.body);
    if (parsed.success) {
      await revokeRefreshToken(parsed.data.refresh_token);
    }
    return reply.send({ message: 'Logged out' });
  });

  // POST /auth/forgot-password
  fastify.post('/auth/forgot-password', async (request, reply) => {
    const schema = z.object({ email: z.string().email() });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Valid email required' });
    }

    const { email } = parsed.data;
    // Always respond with the same message to prevent email enumeration
    const safeReply = { message: 'If that email is registered, a reset link has been sent' };

    const result = await pool.query('SELECT id FROM users WHERE email = $1 AND is_active = true', [email]);
    if (result.rows.length === 0) {
      return reply.send(safeReply);
    }

    const userId = result.rows[0].id;
    const token = generateToken();
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60_000);

    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [userId, token, expiresAt],
    );

    const resetUrl = `${process.env.RESET_TOKEN_BASE_URL}?token=${token}`;
    await sendPasswordResetEmail(email, resetUrl);

    return reply.send(safeReply);
  });

  // POST /auth/reset-password
  fastify.post('/auth/reset-password', async (request, reply) => {
    const schema = z.object({
      token: z.string(),
      password: z.string().min(8),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Validation failed', details: parsed.error.flatten() });
    }

    const { token, password } = parsed.data;

    const result = await pool.query(
      'SELECT id, user_id FROM password_reset_tokens WHERE token = $1 AND expires_at > now() AND used_at IS NULL',
      [token],
    );

    if (result.rows.length === 0) {
      return reply.code(400).send({ error: 'Invalid or expired reset token' });
    }

    const { id: tokenId, user_id } = result.rows[0];
    const passwordHash = await hashPassword(password);

    await pool.query('BEGIN');
    try {
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, user_id]);
      await pool.query('UPDATE password_reset_tokens SET used_at = now() WHERE id = $1', [tokenId]);
      await revokeAllRefreshTokens(user_id);
      await pool.query('COMMIT');
    } catch (err) {
      await pool.query('ROLLBACK');
      throw err;
    }

    return reply.send({ message: 'Password reset successful' });
  });

  // GET /auth/me — returns the authenticated user's profile
  fastify.get('/auth/me', { preHandler: [authenticate] }, async (request, reply) => {
    const { sub, organization_id, role } = request.user;
    const result = await pool.query(
      'SELECT id, name, email, role, organization_id, created_at FROM users WHERE id = $1',
      [sub],
    );
    if (result.rows.length === 0) {
      return reply.code(404).send({ error: 'User not found' });
    }
    return reply.send(result.rows[0]);
  });
}
