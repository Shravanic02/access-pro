import type { NextFunction, Request, Response } from 'express';
import { getDBStatus, isDBReady } from '../config/db.ts';

export function requireDb(_req: Request, res: Response, next: NextFunction): void {
  if (!isDBReady()) {
    const status = getDBStatus();
    res.status(503).json({
      error: status.state === 'not_configured' ? 'DATABASE_NOT_CONFIGURED' : 'DATABASE_UNAVAILABLE',
      message: status.message,
    });
    return;
  }
  next();
}
