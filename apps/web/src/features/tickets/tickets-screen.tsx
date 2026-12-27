'use client';

import {
  BOARD_COLUMNS,
  canManageTickets,
  type BoardColumn,
  type Page,
  type ServiceReportRow,
  type TicketBoard,
  type TicketRow,
} from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { buttonStyles } from '@/components/ui/button';
import { FilterTabs } from '@/components/ui/tabs';
import { useCan, useSession } from '@/features/auth/use-session';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { AssignDialog } from './assign-dialog';
import { ClosedTickets } from './closed-tickets';
import { newTicketPage, reportPage, REPORTS_PATH, TICKETS_PATH } from './ticket-api';
import { TicketCard } from './ticket-card';
import { TicketFilters } from './ticket-filters';

const NO_FILTERS = { departmentId: '', technicianId: '', priority: '' };
const COLUMNS = Object.keys(BOARD_COLUMNS) as BoardColumn[];
const REFRESH_EVERY = 60_000;

export function TicketsScreen() {
  const t = useTranslations('tickets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const [view, setView] = useState<'board' | 'closed'>('board');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [assigning, setAssigning] = useState<TicketRow | null>(null);

  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const { data: board, error } = useQuery({
    queryKey: [`${TICKETS_PATH}/board`, params.toString()],
    queryFn: () => api<TicketBoard>(`${TICKETS_PATH}/board?${params}`),
    refetchInterval: REFRESH_EVERY,
  });
  const { data: reports } = useQuery({
    queryKey: [REPORTS_PATH, 'latest'],
    queryFn: () => api<Page<ServiceReportRow>>(`${REPORTS_PATH}?pageSize=1`),
    enabled: can('service_reports.view'),
  });
  const latest = reports?.items[0];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={board && t('summary', { open: board.unfinished, overdue: board.overdue })}
        actions={
          <>
            {latest && (
              <Link
                href={reportPage(latest.reportNo)}
                className={buttonStyles({ variant: 'outline' })}
              >
                {t('latestReport')}
              </Link>
            )}
            {can('tickets.add') && (
              <Link href={newTicketPage()} className={buttonStyles()}>
                {t('new')}
              </Link>
            )}
          </>
        }
      />
      <div className="mb-5 grid items-end gap-4 sm:grid-cols-3 lg:grid-cols-[repeat(3,minmax(0,12rem))_1fr]">
        <TicketFilters
          value={filters}
          onChange={(part) => setFilters((current) => ({ ...current, ...part }))}
        />
        <div className="sm:col-span-3 lg:col-span-1 lg:justify-self-end">
          <FilterTabs
            label={t('view')}
            value={view}
            onChange={setView}
            options={[
              { value: 'board', label: t('board') },
              { value: 'closed', label: t('closed') },
            ]}
          />
        </div>
      </div>

      {view === 'closed' ? (
        // A new filter starts at the first page again.
        <ClosedTickets key={params.toString()} filters={filters} />
      ) : (
        <>
          {error && <Alert>{errorMessage(error)}</Alert>}
          {!board && !error && <p role="status">{t('loading')}</p>}
          {board && (
            <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0 xl:grid xl:grid-cols-5">
              {COLUMNS.map((column) => (
                <Column
                  key={column}
                  title={t(`columns.${column}`)}
                  count={board.counts[column]}
                  tickets={board.items.filter(({ status }) =>
                    BOARD_COLUMNS[column].some((item) => item === status),
                  )}
                  onAssign={user && canManageTickets(user) ? setAssigning : undefined}
                />
              ))}
            </div>
          )}
        </>
      )}
      {assigning && <AssignDialog ticket={assigning} onClose={() => setAssigning(null)} />}
    </>
  );
}

interface ColumnProps {
  title: string;
  count: number;
  tickets: TicketRow[];
  onAssign?: (ticket: TicketRow) => void;
}

function Column({ title, count, tickets, onAssign }: ColumnProps) {
  const t = useTranslations('tickets');
  return (
    <section className="w-[17rem] shrink-0 snap-start rounded-lg bg-surface-muted p-2.5 xl:w-auto">
      <h2 className="flex justify-between px-1.5 pt-1 pb-2.5 text-[15px] font-bold">
        {title}
        <span className="text-ink-muted">{count}</span>
      </h2>
      <ul className="flex flex-col gap-2.5">
        {tickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            onAssign={onAssign && (() => onAssign(ticket))}
          />
        ))}
      </ul>
      {count === 0 && <p className="px-1.5 pb-2 text-sm text-ink-muted">{t('emptyColumn')}</p>}
      {count > tickets.length && (
        <p className="px-1.5 pt-3 text-sm text-ink-muted">
          {t('moreCards', { count: count - tickets.length })}
        </p>
      )}
    </section>
  );
}
