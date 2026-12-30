import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    const body = { error: { code: err.code, message: err.message } };
    if (err.details) body.error.details = err.details;
    return res.status(err.status).json(body);
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    const message = first
      ? `${first.path.join('.') || 'body'}: ${first.message}`
      : 'Invalid request data';
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      },
    });
  }

  // Invalid JSON body from express.json()
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body must be valid JSON',
      },
    });
  }

  // PostgreSQL invalid UUID syntax
  if (err?.code === '22P02') {
    return res.status(400).json({
      error: {
        code: 'INVALID_ID',
        message: 'Invalid identifier format',
      },
    });
  }

  console.error('Unhandled server error:', err?.message || err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on the server. Please try again.',
    },
  });
}
