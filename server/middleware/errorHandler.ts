import type { NextFunction, Request, Response } from 'express';
import { validationResult } from 'express-validator';

export function handleValidation(req: Request, res: Response, next: NextFunction): void {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: errors.array()[0]?.msg || 'Invalid input provided.',
      details: errors.array().map((e) => ({
        field: 'path' in e ? e.path : 'unknown',
        message: e.msg,
      })),
    });
    return;
  }
  next();
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  console.error('[AccessPro 360] Unhandled error:', err.message);

  if (err.name === 'CastError') {
    res.status(400).json({ error: 'INVALID_IDENTIFIER', message: 'Invalid resource identifier format.' });
    return;
  }

  if (err.name === 'ValidationError') {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Data failed validation checks.' });
    return;
  }

  res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected server error occurred.',
  });
}
