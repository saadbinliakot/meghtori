import { Request, Response, NextFunction } from 'express';

interface AppError extends Error {
  status?: number;
  code?: string;
}

export function errorHandler(err: AppError, _req: Request, res: Response, _next: NextFunction): void {
  if (err.status && err.code) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (err.name === 'CastError') {
    res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid ID format' } });
    return;
  }

  if (err.name === 'ValidationError') {
    res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.message } });
    return;
  }

  console.error(err.stack);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: err.message } });
}
