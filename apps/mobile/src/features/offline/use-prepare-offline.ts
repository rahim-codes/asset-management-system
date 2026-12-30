import type { TicketRow } from '@ams/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useCan, useUser } from '@/features/auth/session';
import { masterOptionsQuery } from '@/features/setup/use-master';
import { stockOptionsQuery } from '@/features/stock/stock-api';
import { ticketQuery } from '@/features/tickets/ticket-api';

const HOUR = 3_600_000;
const FRESH_MS = 5 * 60_000;
const MAX_TICKETS = 20;

/** Loads what a user needs next to a machine without internet: the lists, and their own work. */
export function usePrepareOffline(tickets: TicketRow[] | undefined) {
  const queryClient = useQueryClient();
  const can = useCan();
  const { id } = useUser();
  const raises = can('tickets.add');
  const repairs = can('service_reports.edit');
  const work = repairs
    ? tickets?.filter(({ assignedTo, status }) => assignedTo?.id === id && status !== 'RESOLVED')
    : [];
  const ticketNos =
    work
      ?.slice(0, MAX_TICKETS)
      .map(({ ticketNo }) => ticketNo)
      .join() ?? '';

  useEffect(() => {
    if (raises) {
      void queryClient.prefetchQuery({ ...masterOptionsQuery('problem-types'), staleTime: HOUR });
    }
    if (repairs) void queryClient.prefetchQuery({ ...stockOptionsQuery, staleTime: HOUR });
  }, [queryClient, raises, repairs]);
  useEffect(() => {
    const load = async () => {
      for (const ticketNo of ticketNos.split(',').filter(Boolean)) {
        await queryClient.prefetchQuery({ ...ticketQuery(ticketNo), staleTime: FRESH_MS });
      }
    };
    void load();
  }, [queryClient, ticketNos]);
}
