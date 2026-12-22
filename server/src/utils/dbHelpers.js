/**
 * Returns the current UTC timestamp in ISO-8601 format (sortable & SQLite-friendly).
 */
export function nowIso() {
  return new Date().toISOString();
}

/**
 * Converts a JS Date or ISO string to an ISO-8601 UTC string for SQLite TEXT columns.
 * Returns null for empty/invalid inputs.
 */
export function toSqlTimestamp(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Safely parses a JSON TEXT column value.
 */
export function parseJson(value, fallback = null) {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

/**
 * Normalizes a SQLite timestamp TEXT string into an ISO-8601 UTC string.
 */
export function toIsoOrNull(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
