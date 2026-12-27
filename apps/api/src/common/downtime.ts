import type { TicketPriority } from '../generated/prisma/client.js';

export interface DowntimeTicket {
  priority: TicketPriority;
  createdAt: Date;
  resolvedAt: Date | null;
  closedAt: Date | null;
  report: { startedAt: Date } | null;
}
/** What a query must select to use these functions. */
export const DOWNTIME_SELECT = {
  priority: true,
  createdAt: true,
  resolvedAt: true,
  closedAt: true,
  report: { select: { startedAt: true } },
} as const;

/**
 * FR-30: how long one asset could not be used. An urgent ticket means "work has stopped", so it
 * counts from the ticket on. For the others the asset stands still only while it is repaired.
 * Tickets that overlap count once.
 */
export function downtimeMinutes(tickets: DowntimeTicket[], from: Date, to: Date): number {
  const periods = tickets
    .flatMap(({ priority, createdAt, resolvedAt, closedAt, report }) => {
      // Without a report nobody worked on it: a mistake that was cancelled, or still waiting.
      const start = priority === 'URGENT' && (report || !closedAt) ? createdAt : report?.startedAt;
      if (!start) return [];
      const end = resolvedAt ?? closedAt ?? to;
      return [{ start: Math.max(+start, +from), end: Math.min(+end, +to) }];
    })
    .filter(({ start, end }) => end > start)
    .sort((a, b) => a.start - b.start);
  let total = 0;
  let until = 0;
  for (const { start, end } of periods) {
    total += Math.max(0, end - Math.max(start, until));
    until = Math.max(until, end);
  }
  return Math.round(total / 60_000);
}

export const toHours = (minutes: number) => Math.round(minutes / 6) / 10;
