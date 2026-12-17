import type { Request } from 'express';
import { Types } from 'mongoose';
import { AuditLog, type IAuditLog } from '../models/AuditLog.ts';
import { Notification, type INotification } from '../models/Notification.ts';
import { getClientIp } from '../utils/crypto.ts';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'token',
  'accesstoken',
  'refreshtoken',
  'resettoken',
  'secret',
  'authorization',
]);

function redactMetadata(input: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      cleaned[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      cleaned[k] = redactMetadata(v as Record<string, unknown>);
    } else {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

export interface AuditInput {
  req?: Request;
  actor?: {
    id?: string | Types.ObjectId | null;
    email?: string;
    name?: string;
    roleSlug?: string;
  };
  action: string;
  targetType: IAuditLog['targetType'];
  targetId?: string;
  targetLabel?: string;
  status?: IAuditLog['status'];
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(input: AuditInput): Promise<void> {
  try {
    const actor = input.actor || (input.req?.authUser
      ? {
          id: input.req.authUser.id,
          email: input.req.authUser.email,
          name: input.req.authUser.name,
          roleSlug: input.req.authUser.roleSlug,
        }
      : undefined);

    await AuditLog.create({
      actorId: actor?.id ? new Types.ObjectId(String(actor.id)) : null,
      actorEmail: actor?.email || 'anonymous',
      actorName: actor?.name || 'System / Anonymous',
      actorRole: actor?.roleSlug || 'NONE',
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId || '',
      targetLabel: input.targetLabel || '',
      status: input.status || 'success',
      ipAddress: input.req ? getClientIp(input.req) : 'internal',
      userAgent: input.req ? String(input.req.headers['user-agent'] || '').slice(0, 240) : '',
      metadata: redactMetadata(input.metadata),
    });
  } catch (err) {
    console.error('[AccessPro 360] Failed to persist audit log:', err instanceof Error ? err.message : err);
  }
}

export async function createNotification(input: {
  userId: string | Types.ObjectId;
  title: string;
  message: string;
  category?: INotification['category'];
  link?: string;
}): Promise<void> {
  try {
    await Notification.create({
      userId: new Types.ObjectId(String(input.userId)),
      title: input.title.slice(0, 120),
      message: input.message.slice(0, 300),
      category: input.category || 'system',
      link: input.link || '',
    });
  } catch (err) {
    console.error('[AccessPro 360] Failed to create notification:', err instanceof Error ? err.message : err);
  }
}
