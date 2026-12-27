import type { TicketLogRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { useDuration } from './use-ticket-time';

/** What happened, from the first line to the last. */
export function TicketTimeline({ logs }: { logs: TicketLogRow[] }) {
  const t = useTranslations('tickets');
  const duration = useDuration();

  const describe = ({ user, event, note, details }: TicketLogRow) => {
    const { technician, priority, hours, amount, limit, until, lateMinutes } = details;
    return [
      t('by', { name: user ?? t('system') }),
      technician && t('to', { name: technician }),
      priority &&
        hours !== undefined &&
        t('priorityLimit', { priority: t(`priorities.${priority}`), hours }),
      amount !== undefined &&
        (limit === undefined
          ? t('amount', { amount: formatMoney(amount) })
          : t('overLimit', { amount: formatMoney(amount), limit: formatMoney(limit) })),
      until && t('until', { date: formatDate(until) }),
      lateMinutes !== undefined && t('overTime', { time: duration(lateMinutes) }),
      event === 'AUTO_CLOSED' && t('noAnswer'),
      note,
    ].filter(Boolean) as string[];
  };

  return (
    <section className="rounded-lg bg-surface p-6 print:hidden">
      <h2 className="mb-4 text-lg font-bold">{t('whatHappened')}</h2>
      <ol className="flex flex-col">
        {logs.map((log) => (
          <li key={log.id} className="relative border-l-2 border-line pb-5 pl-4 last:pb-0">
            <span
              className="absolute top-1.5 -left-[7px] size-3 rounded-full bg-brand"
              aria-hidden="true"
            />
            <time dateTime={log.createdAt} className="text-sm text-ink-muted">
              {formatDateTime(log.createdAt)}
            </time>
            <p className="font-bold">{t(`events.${log.event}`)}</p>
            {describe(log).map((line, index) => (
              <p key={index} className="text-[15px] break-words text-ink-muted">
                {line}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
