// Dhaka is six hours ahead all year. It has no summer time.
const OFFSET = '+06:00';
const OFFSET_MS = 6 * 3_600_000;

/** The calendar day in Dhaka, such as 2026-12-22. */
export const dayInDhaka = (date = new Date()) =>
  new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);

export const startOfDay = (day: string) => new Date(`${day}T00:00:00${OFFSET}`);
export const endOfDay = (day: string) => new Date(`${day}T23:59:59.999${OFFSET}`);

/** For a DATE column, which has no time zone. */
export const toDay = (date: Date) => date.toISOString().slice(0, 10);
