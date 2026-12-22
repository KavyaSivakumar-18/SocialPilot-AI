import { DateTime } from 'luxon';

/**
 * Converts a local datetime string ("YYYY-MM-DDTHH:mm") in an IANA timezone to a JS Date (UTC).
 */
export function localToUtcDate(localDateTime, timezone = 'UTC') {
  const zone = DateTime.local().setZone(timezone).isValid ? timezone : 'UTC';
  const dt = DateTime.fromISO(localDateTime, { zone });
  if (!dt.isValid) {
    throw new Error(`Invalid date/time "${localDateTime}" for timezone "${zone}".`);
  }
  return dt.toUTC().toJSDate();
}

/**
 * Generates non-overlapping UTC Date slots across [startDate, endDate] using publishingTimes & postsPerDay,
 * skipping any slots that conflict with existingScheduledDates (within a 5-minute buffer) or lie in the past.
 */
export function generateAvailableSlots({
  startDate,
  endDate,
  publishingTimes = ['09:00', '13:00', '18:00'],
  postsPerDay = 3,
  timezone = 'UTC',
  neededCount = 1,
  existingScheduledDates = [],
}) {
  const zone = DateTime.local().setZone(timezone).isValid ? timezone : 'UTC';
  const start = DateTime.fromISO(startDate, { zone }).startOf('day');
  const end = DateTime.fromISO(endDate, { zone }).startOf('day');

  if (!start.isValid || !end.isValid) {
    throw new Error('Invalid start or end date.');
  }
  if (end < start) {
    throw new Error('End date must be on or after start date.');
  }

  const now = DateTime.utc();
  const normalizedTimes = Array.from(
    new Set(
      publishingTimes
        .map((t) => String(t).trim())
        .filter((t) => /^\d{2}:\d{2}$/.test(t))
    )
  ).sort();

  if (normalizedTimes.length === 0) {
    throw new Error('Provide at least one valid publishing time in HH:mm format.');
  }

  const maxPerDay = Math.max(1, Math.min(Number(postsPerDay) || normalizedTimes.length, 48));
  const existingMs = existingScheduledDates.map((d) => new Date(d).getTime());
  const MIN_GAP_MS = 5 * 60 * 1000; // 5-minute overlap protection

  const isSlotFree = (utcMs) => {
    for (const ex of existingMs) {
      if (Math.abs(ex - utcMs) < MIN_GAP_MS) return false;
    }
    return true;
  };

  const slots = [];
  let cursor = start;
  while (cursor <= end && slots.length < neededCount) {
    let dayUsed = 0;

    // First pass: use user-configured times in order
    for (const timeStr of normalizedTimes) {
      if (dayUsed >= maxPerDay || slots.length >= neededCount) break;
      const [hh, mm] = timeStr.split(':').map(Number);
      const candidate = cursor.set({ hour: hh, minute: mm, second: 0, millisecond: 0 }).toUTC();
      if (candidate <= now.plus({ minutes: 1 })) continue;
      if (isSlotFree(candidate.toMillis())) {
        slots.push(candidate.toJSDate());
        existingMs.push(candidate.toMillis());
        dayUsed += 1;
      }
    }

    // If user wants more posts/day than provided times (e.g. 100 posts in 7 days = ~15/day),
    // gracefully fill extra non-overlapping slots spaced evenly between 08:00 and 22:00.
    if (dayUsed < maxPerDay && slots.length < neededCount) {
      const windowStart = 8 * 60;
      const windowEnd = 22 * 60;
      const remaining = maxPerDay - dayUsed;
      const idealStep = Math.max(15, Math.floor((windowEnd - windowStart) / (remaining + 1)));

      // First try evenly spaced slots
      for (let i = 1; i <= remaining && dayUsed < maxPerDay && slots.length < neededCount; i += 1) {
        const totalMins = windowStart + idealStep * i;
        if (totalMins > windowEnd) break;
        const hh = Math.floor(totalMins / 60);
        const mm = totalMins % 60;
        const candidate = cursor.set({ hour: hh, minute: mm, second: 0, millisecond: 0 }).toUTC();
        if (candidate <= now.plus({ minutes: 1 })) continue;
        if (isSlotFree(candidate.toMillis())) {
          slots.push(candidate.toJSDate());
          existingMs.push(candidate.toMillis());
          dayUsed += 1;
        }
      }

      // Fallback pass: pick any remaining free 15-min slot in 07:00-23:00 so maxPerDay is honored
      for (
        let totalMins = 7 * 60;
        totalMins <= 23 * 60 && dayUsed < maxPerDay && slots.length < neededCount;
        totalMins += 15
      ) {
        const hh = Math.floor(totalMins / 60);
        const mm = totalMins % 60;
        const candidate = cursor.set({ hour: hh, minute: mm, second: 0, millisecond: 0 }).toUTC();
        if (candidate <= now.plus({ minutes: 1 })) continue;
        if (isSlotFree(candidate.toMillis())) {
          slots.push(candidate.toJSDate());
          existingMs.push(candidate.toMillis());
          dayUsed += 1;
        }
      }
    }

    cursor = cursor.plus({ days: 1 });
  }

  return slots;
}
