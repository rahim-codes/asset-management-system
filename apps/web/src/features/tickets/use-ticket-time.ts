import type { TicketRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useNow } from '@/lib/use-now';

const HOUR = 60;
const DAY = 24 * HOUR;

/** "3 h", "2 days". One unit is enough to decide what comes first. */
export function useDuration() {
  const t = useTranslations('tickets.duration');
  return (minutes: number) => {
    if (minutes < HOUR) return t('minutes', { count: Math.max(1, Math.floor(minutes)) });
    if (minutes < DAY) return t('hours', { count: Math.floor(minutes / HOUR) });
    return t('days', { count: Math.floor(minutes / DAY) });
  };
}

/** How much of the time limit is left. The clock stands still while pausedAt is set. */
export function useTimeLeft() {
  const t = useTranslations('tickets');
  const duration = useDuration();
  const now = useNow();
  return ({ status, dueAt, pausedAt }: Pick<TicketRow, 'status' | 'dueAt' | 'pausedAt'>) => {
    const left = (Date.parse(dueAt) - (pausedAt ? Date.parse(pausedAt) : now)) / 60_000;
    const isLate = left < 0;
    if (status === 'RESOLVED' || status === 'CLOSED') {
      return { isLate, text: t(isLate ? 'doneLate' : 'done') };
    }
    return {
      isLate,
      text: isLate ? t('late', { time: duration(-left) }) : t('left', { time: duration(left) }),
    };
  };
}
