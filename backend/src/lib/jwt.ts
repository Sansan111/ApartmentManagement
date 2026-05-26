import jwt from 'jsonwebtoken';

export type Role = 'owner' | 'staff' | 'tenant';

export interface TokenPayload {
  sub: string;
  organization_id: string;
  role: Role;
}

export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET!, { expiresIn: '15m' });
}

export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, process.env.ACCESS_TOKEN_SECRET!) as TokenPayload;
}
