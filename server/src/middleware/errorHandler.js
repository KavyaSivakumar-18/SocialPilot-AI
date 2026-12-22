export class AppError extends Error {
  constructor(message, statusCode = 400, code = undefined, extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = Boolean(extra.retryable);
    this.details = extra.details || undefined;
  }
}

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
  if (err.name === 'MulterError') {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size.'
        : err.message;
    return res.status(400).json({ message: msg });
  }

  // PostgreSQL unique constraint violation
  if (err.code === '23505') {
    return res.status(409).json({ message: 'A record with that unique value already exists.' });
  }

  // PostgreSQL foreign key constraint violation
  if (err.code === '23503') {
    return res.status(400).json({ message: 'Referenced database record does not exist or is in use.' });
  }

  // PostgreSQL invalid input syntax (e.g. bad integer/timestamp format)
  if (err.code === '22P02') {
    return res.status(400).json({ message: 'Invalid input value format.' });
  }

  // PostgreSQL connection / auth / missing DB errors
  if (
    err.code === 'ECONNREFUSED' ||
    err.code === '28P01' ||
    err.code === '3D000' ||
    err.code === 'ETIMEDOUT'
  ) {
    return res.status(503).json({
      message: `PostgreSQL database error (${err.code}). Verify DB credentials in server/.env and that database socialpilot_ai exists.`,
    });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err.message);
  }

  res.status(statusCode).json({
    message: err.message || 'Internal Backend error.',
    code: err.code,
    retryable: Boolean(err.retryable),
    ...(err.details ? { details: err.details } : {}),
  });
}
