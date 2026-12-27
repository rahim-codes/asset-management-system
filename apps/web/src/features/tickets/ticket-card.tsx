import type { TicketRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useLocalName } from '@/features/setup/use-master';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { ticketPage } from './ticket-api';
import { UrgentBadge } from './ticket-badges';
import { useTimeLeft } from './use-ticket-time';

interface TicketCardProps {
  ticket: TicketRow;
  /** Set when this user may give the ticket to a technician. */
  onAssign?: () => void;
}

export function TicketCard({ ticket, onAssign }: TicketCardProps) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  const { text: time, isLate } = useTimeLeft()(ticket);
  const { asset, status, waitingNote, waitingUntil, assignedTo } = ticket;

  const place = [ticket.department.name, asset.location ?? asset.employee]
    .filter(Boolean)
    .join(', ');
  const waitingFor = [
    t(`status.${status}`),
    waitingNote,
    waitingUntil && t('until', { date: formatDate(waitingUntil) }),
  ]
    .filter(Boolean)
    .join(', ');
  const isWaiting = ['WAITING_APPROVAL', 'WAITING_PARTS', 'AT_VENDOR'].includes(status);

  return (
    <li className="relative flex flex-col gap-1.5 rounded-lg bg-surface p-3.5 text-[15px] hover:outline hover:outline-line-strong">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-ink-muted">{ticket.ticketNo}</span>
        <span className={cn('font-semibold', isLate ? 'text-danger-ink' : 'text-ink-muted')}>
          {time}
        </span>
      </div>
      {/* The link covers the card, so the whole card can be pressed. */}
      <Link
        href={ticketPage(ticket.ticketNo)}
        className="leading-snug font-bold after:absolute after:inset-0 after:rounded-lg"
      >
        {asset.name}, {localName(ticket.problem)}
      </Link>
      <p className="text-sm text-ink-muted">
        {isWaiting ? waitingFor : status === 'RESOLVED' ? t('waitingForUser') : place}
      </p>
      {(assignedTo || ticket.priority === 'URGENT') && (
        <p className="flex items-center justify-between gap-2 text-sm font-semibold text-brand-ink">
          {assignedTo?.name}
          <UrgentBadge priority={ticket.priority} />
        </p>
      )}
      {status === 'OPEN' && onAssign && (
        <Button variant="outline" onClick={onAssign} className="relative mt-1 self-start">
          {t('assign')}
          <span className="sr-only"> {ticket.ticketNo}</span>
        </Button>
      )}
    </li>
  );
}
