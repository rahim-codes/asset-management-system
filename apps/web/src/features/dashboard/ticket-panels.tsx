import type { Dashboard, TicketBoard, TicketRow, TicketStatus } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Panel } from '@/components/ui/panel';
import { Stat } from '@/components/ui/stat';
import { useLocalName } from '@/features/setup/use-master';
import { ticketPage, TICKETS_PATH } from '@/features/tickets/ticket-api';
import { useTimeLeft } from '@/features/tickets/use-ticket-time';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/use-error-message';

const VISIBLE = 6;
const EVERY_MINUTE = 60_000;

/** The same answer as the board without filters, so both share one request. */
const useBoard = () =>
  useQuery({
    queryKey: [`${TICKETS_PATH}/board`, ''],
    queryFn: () => api<TicketBoard>(`${TICKETS_PATH}/board?`),
    refetchInterval: EVERY_MINUTE,
  });

function TicketList({ tickets }: { tickets: TicketRow[] }) {
  const t = useTranslations();
  const localName = useLocalName();
  const timeLeft = useTimeLeft();
  return (
    <ul>
      {tickets.map((ticket) => {
        const { text, isLate } = timeLeft(ticket);
        const state =
          ticket.status === 'OPEN'
            ? t('dashboard.notAssigned')
            : [t(`tickets.status.${ticket.status}`), ticket.assignedTo?.name].join(', ');
        return (
          <li
            key={ticket.id}
            className="flex justify-between gap-4 border-b border-line py-2.5 text-[15px] last:border-0"
          >
            <span className="min-w-0">
              <Link href={ticketPage(ticket.ticketNo)} className="font-semibold underline">
                {ticket.asset.name}, {localName(ticket.problem)}
              </Link>
              <span className="block text-sm text-ink-muted">
                {[ticket.ticketNo, ticket.department.name, state].join(', ')}
              </span>
            </span>
            <span className={cn('font-semibold whitespace-nowrap', isLate && 'text-danger-ink')}>
              {text}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface TicketPanelProps {
  today: NonNullable<Dashboard['ticketsToday']>;
  mayAssign: boolean;
}

/** What ends first is on top, so a technician starts there. */
export function TicketPanel({ today, mayAssign }: TicketPanelProps) {
  const t = useTranslations('dashboard');
  const errorMessage = useErrorMessage();
  const { data: board, error } = useBoard();
  const open = board?.items.filter(({ status }) => status !== 'RESOLVED') ?? [];
  return (
    <Panel
      title={t('ticketsToday')}
      aside={
        <Link href={TICKETS_PATH} className="text-[15px] text-brand-ink underline">
          {t('allTickets')}
        </Link>
      }
    >
      {error && <Alert>{errorMessage(error)}</Alert>}
      {board && (
        <>
          <dl className="mb-3 grid grid-cols-4 gap-3">
            <Stat label={t('new')} value={String(today.opened)} />
            <Stat label={t('pending')} value={String(board.unfinished)} />
            <Stat label={t('overdue')} value={String(board.overdue)} isBad={board.overdue > 0} />
            <Stat label={t('closed')} value={String(today.closed)} />
          </dl>
          {mayAssign && board.counts.open > 0 && (
            <p className="mb-2 rounded-md bg-danger-soft px-3 py-2 text-[15px] text-danger-ink">
              {t('waitForTechnician', { count: board.counts.open })}
            </p>
          )}
          {open.length === 0 && <p className="text-ink-muted">{t('noTickets')}</p>}
          <TicketList tickets={open.slice(0, VISIBLE)} />
        </>
      )}
    </Panel>
  );
}

interface WaitingPanelProps {
  title: string;
  status: TicketStatus;
}

/** Tickets that wait for this user. Hidden when there are none. */
export function WaitingPanel({ title, status: waitsAs }: WaitingPanelProps) {
  const { data: board } = useBoard();
  const waiting = board?.items.filter(({ status }) => status === waitsAs) ?? [];
  if (waiting.length === 0) return null;
  return (
    <Panel title={title} className="border-2 border-brand">
      <TicketList tickets={waiting} />
    </Panel>
  );
}
