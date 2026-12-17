import type { Request, Response } from 'express';
import { AuditLog } from '../models/AuditLog.ts';

function sanitizeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listAuditLogs(req: Request, res: Response): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  const filter: Record<string, unknown> = {};
  if (action && action !== 'ALL') {
    filter.action = action;
  }
  if (status && ['success', 'failure', 'denied'].includes(status)) {
    filter.status = status;
  }
  if (search) {
    const safeRegex = new RegExp(sanitizeRegex(search), 'i');
    filter.$or = [
      { actorEmail: safeRegex },
      { actorName: safeRegex },
      { targetLabel: safeRegex },
      { action: safeRegex },
    ];
  }

  const [logs, total, distinctActions] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
    AuditLog.distinct('action'),
  ]);

  res.json({
    logs,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    actions: distinctActions.sort(),
  });
}
