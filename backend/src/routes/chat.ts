import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db/client';
import { authenticate } from '../middleware/authenticate';
import { chatEmitter, emitMessage } from '../lib/chatEmitter';
import { notify } from '../lib/notifications';

export async function chatRoutes(fastify: FastifyInstance) {
  // GET /chat/threads — admin sees all threads, tenant sees their own
  fastify.get('/chat/threads', { preHandler: [authenticate] }, async (request, reply) => {
    const { organization_id, role, sub } = request.user;

    if (role === 'tenant') {
      // Get or create thread for this tenant
      let thread = await pool.query('SELECT * FROM chat_threads WHERE tenant_id = $1', [sub]);
      if (!thread.rows[0]) {
        thread = await pool.query(
          'INSERT INTO chat_threads (organization_id, tenant_id) VALUES ($1,$2) RETURNING *',
          [organization_id, sub],
        );
      }
      return reply.send([thread.rows[0]]);
    }

    const result = await pool.query(
      `SELECT t.*, u.name AS tenant_name, u.email AS tenant_email
       FROM chat_threads t
       JOIN users u ON u.id = t.tenant_id
       WHERE t.organization_id = $1
       ORDER BY t.last_message_at DESC NULLS LAST`,
      [organization_id],
    );
    return reply.send(result.rows);
  });

  // GET /chat/threads/:id/messages
  fastify.get('/chat/threads/:id/messages', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id, role, sub } = request.user;

    const thread = await pool.query(
      'SELECT * FROM chat_threads WHERE id = $1 AND organization_id = $2',
      [id, organization_id],
    );
    if (!thread.rows[0]) return reply.code(404).send({ error: 'Not found' });
    if (role === 'tenant' && thread.rows[0].tenant_id !== sub) return reply.code(403).send({ error: 'Forbidden' });

    // Mark as read
    if (role === 'tenant') {
      await pool.query('UPDATE chat_threads SET tenant_unread_count = 0 WHERE id = $1', [id]);
    } else {
      await pool.query('UPDATE chat_threads SET admin_unread_count = 0 WHERE id = $1', [id]);
    }

    const messages = await pool.query(
      `SELECT m.*, u.name AS sender_name FROM chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.thread_id = $1 ORDER BY m.created_at ASC`,
      [id],
    );
    return reply.send(messages.rows);
  });

  // POST /chat/threads/:id/messages
  fastify.post('/chat/threads/:id/messages', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { organization_id, role, sub } = request.user;

    const thread = await pool.query(
      'SELECT * FROM chat_threads WHERE id = $1 AND organization_id = $2',
      [id, organization_id],
    );
    if (!thread.rows[0]) return reply.code(404).send({ error: 'Not found' });
    if (role === 'tenant' && thread.rows[0].tenant_id !== sub) return reply.code(403).send({ error: 'Forbidden' });

    const schema = z.object({ content: z.string().min(1).optional(), image_url: z.string().url().optional() })
      .refine((d) => d.content || d.image_url, { message: 'content or image_url required' });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

    const message = await pool.query(
      `INSERT INTO chat_messages (organization_id, thread_id, sender_id, sender_role, content, image_url)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [organization_id, id, sub, role, parsed.data.content ?? null, parsed.data.image_url ?? null],
    );

    // Update thread metadata and unread counts
    const isTenant = role === 'tenant';
    await pool.query(
      `UPDATE chat_threads SET last_message_at = now(),
        admin_unread_count = admin_unread_count + $1,
        tenant_unread_count = tenant_unread_count + $2
       WHERE id = $3`,
      [isTenant ? 1 : 0, isTenant ? 0 : 1, id],
    );

    // Real-time push to SSE subscribers
    emitMessage({ threadId: id, message: message.rows[0] });

    // Push notification to the other party
    if (isTenant) {
      const admins = await pool.query(
        `SELECT id FROM users WHERE organization_id = $1 AND role IN ('owner','staff') AND is_active = true`,
        [organization_id],
      );
      for (const admin of admins.rows) {
        await notify(organization_id, admin.id, 'New Message', 'A tenant sent you a message.');
      }
    } else {
      await notify(organization_id, thread.rows[0].tenant_id, 'New Message', 'You have a new reply from the admin team.');
    }

    return reply.code(201).send(message.rows[0]);
  });

  // POST /chat/threads/:id/images — upload image in chat
  fastify.post('/chat/threads/:id/images', { preHandler: [authenticate] }, async (request, reply) => {
    const data = await (request as any).file();
    if (!data) return reply.code(400).send({ error: 'File required' });
    const uploadsDir = path.join(process.cwd(), 'uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    const filename = `chat-${crypto.randomBytes(8).toString('hex')}${path.extname(data.filename)}`;
    await fs.promises.writeFile(path.join(uploadsDir, filename), await data.toBuffer());
    return reply.send({ url: `/uploads/${filename}` });
  });

  // GET /chat/threads/:id/events — SSE endpoint for real-time messages
  fastify.get('/chat/threads/:id/events', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const listener = (event: { threadId: string; message: unknown }) => {
      if (event.threadId === id) {
        reply.raw.write(`data: ${JSON.stringify(event.message)}\n\n`);
      }
    };
    chatEmitter.on('message', listener);

    const keepAlive = setInterval(() => reply.raw.write(':ping\n\n'), 20_000);

    request.raw.on('close', () => {
      chatEmitter.off('message', listener);
      clearInterval(keepAlive);
    });
  });
}
