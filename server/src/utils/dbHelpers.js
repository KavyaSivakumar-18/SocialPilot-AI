/**
 * Converts a JS Date or ISO string to a UTC Date instance suitable for PostgreSQL TIMESTAMPTZ.
 * Returns null for empty/invalid inputs.
 */
export function toPgTimestamp(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Safely parses a PostgreSQL JSON/JSONB column value (node-postgres returns objects/arrays directly).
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
 * Converts a PostgreSQL TIMESTAMPTZ Date or ISO string to an ISO-8601 UTC string for JSON responses.
 */
export function toIsoOrNull(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
