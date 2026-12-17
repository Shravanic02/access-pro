import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { getEnvConfig } from '../config/env.ts';

const BCRYPT_ROUNDS = 12;
export const REFRESH_COOKIE_NAME = 'ap360_refresh';

export interface AccessTokenPayload {
  sub: string;
  roleSlug: string;
  tokenVersion: number;
  type: 'access';
}

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, reason: 'Password must be at least 10 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one lowercase letter.' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one number.' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one special character.' };
  }
  return { valid: true };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  const { jwtAccessSecret, accessTokenTtlSeconds } = getEnvConfig();
  return jwt.sign({ ...payload, type: 'access' }, jwtAccessSecret, {
    expiresIn: accessTokenTtlSeconds,
    issuer: 'accesspro-360',
    audience: 'accesspro-360-api',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const { jwtAccessSecret } = getEnvConfig();
  const decoded = jwt.verify(token, jwtAccessSecret, {
    issuer: 'accesspro-360',
    audience: 'accesspro-360-api',
  }) as AccessTokenPayload;
  if (!decoded || decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid access token payload.');
  }
  return decoded;
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export function setRefreshCookie(res: Response, req: Request, rawRefreshToken: string): void {
  const { refreshTokenTtlDays } = getEnvConfig();
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeMs = refreshTokenTtlDays * 24 * 60 * 60 * 1000;

  if (isHttps) {
    // Emit Partitioned attribute alongside HttpOnly; Secure; SameSite=None for iframe preview compatibility
    const expires = new Date(Date.now() + maxAgeMs).toUTCString();
    res.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawRefreshToken)}; Path=/api/auth; Max-Age=${Math.floor(maxAgeMs / 1000)}; Expires=${expires}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: maxAgeMs,
    });
  }
}

export function clearRefreshCookie(res: Response, req: Request): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=; Path=/api/auth; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/api/auth',
    });
  }
}
