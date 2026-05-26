import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyAccessToken, TokenPayload, Role } from '../lib/jwt';

declare module 'fastify' {
  interface FastifyRequest {
    user: TokenPayload;
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'Missing authorization header' });
  }
  try {
    request.user = verifyAccessToken(auth.slice(7));
  } catch {
    return reply.code(401).send({ error: 'Invalid or expired token' });
  }
}

export function requireRole(...allowed: Role[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!allowed.includes(request.user.role)) {
      reply.code(403).send({ error: 'Insufficient permissions' });
    }
  };
}
