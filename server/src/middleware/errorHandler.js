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

  // SQLite constraint errors
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || err.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
    return res.status(409).json({ message: 'A record with that unique value already exists.' });
  }

  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    return res.status(400).json({ message: 'Referenced database record does not exist or is in use.' });
  }

  if (err.code === 'SQLITE_CONSTRAINT_CHECK') {
    return res.status(400).json({ message: 'Invalid value provided for a constrained field.' });
  }

  if (err.code === 'SQLITE_BUSY' || err.code === 'SQLITE_LOCKED') {
    return res.status(503).json({
      message: 'SQLite Database is briefly busy. Please retry in a moment.',
      retryable: true,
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
