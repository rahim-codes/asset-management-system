import type {
  EarlierSolution,
  Page,
  ReportFormValues,
  ServiceReportInput,
  TicketAsset,
  TicketAssetOption,
  TicketBoard,
  TicketDetail,
  TicketPerson,
  TicketRow,
} from '@ams/shared';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { ASSETS } from '@/features/assets/asset-api';
import { useUser } from '@/features/auth/session';
import { outbox, type NewTicket } from '@/features/offline/outbox';
import { STOCK } from '@/features/stock/stock-api';
import { api } from '@/lib/api-client';
import { DASHBOARD, EVERY_MINUTE, SHORT_MS } from '@/lib/query';

const TICKETS = 'tickets';

export const ticketPage = (ticketNo: string, photo?: 'failed'): Href => ({
  pathname: '/ticket/[ticketNo]',
  params: { ticketNo, ...(photo && { photo }) },
});
export const newTicketPage = (asset?: string): Href => ({
  pathname: '/ticket/new',
  params: asset ? { asset } : {},
});

export const ticketQuery = (ticketNo: string) =>
  queryOptions({
    queryKey: [TICKETS, ticketNo],
    queryFn: () => api<TicketDetail>(`/tickets/${encodeURIComponent(ticketNo)}`),
  });
export const useTicket = (ticketNo: string) => useQuery(ticketQuery(ticketNo));

export const useTicketAsset = (code: string) =>
  useQuery({
    queryKey: [TICKETS, 'asset', code],
    queryFn: () => api<TicketAsset>(`/tickets/assets/${encodeURIComponent(code)}`),
    enabled: code !== '',
  });

export const useNearbyAssets = (search: string) =>
  useQuery({
    queryKey: [TICKETS, 'nearby', search],
    queryFn: () => api<TicketAssetOption[]>(`/tickets/assets?${new URLSearchParams({ search })}`),
    enabled: search.length >= 2,
    gcTime: SHORT_MS,
  });

const mine = (isMine: boolean) => new URLSearchParams(isMine ? { mine: 'true' } : {});

interface ListOptions {
  /** Only what this user raised. */
  isMine?: boolean;
  enabled?: boolean;
}

/** Everything that is not closed. What must be done first is on top. */
export const useBoard = ({ isMine = false, enabled = true }: ListOptions = {}) =>
  useQuery({
    queryKey: [TICKETS, 'board', isMine],
    queryFn: () => api<TicketBoard>(`/tickets/board?${mine(isMine)}`),
    refetchInterval: EVERY_MINUTE,
    enabled,
  });

export const useClosedTickets = ({ isMine = false, enabled = true }: ListOptions) =>
  useQuery({
    queryKey: [TICKETS, 'closed', isMine],
    queryFn: () => api<Page<TicketRow>>(`/tickets/closed?${mine(isMine)}`),
    enabled,
  });

export const useTechnicians = () =>
  useQuery({
    queryKey: ['technicians'],
    queryFn: () => api<TicketPerson[]>('/tickets/technicians'),
  });

export const useEarlierSolutions = (ticketId: string, enabled: boolean) =>
  useQuery({
    queryKey: [TICKETS, ticketId, 'solutions'],
    queryFn: () => api<EarlierSolution[]>(`/tickets/${ticketId}/solutions`),
    enabled,
  });

/** A ticket also changes its asset, the store and the numbers on Home. */
export function useRefreshTickets() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [TICKETS, ASSETS, STOCK, DASHBOARD].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}

/** Sends one step of the workflow, for example useTicketStep(id, 'confirm'). */
export function useTicketStep(ticketId: string, step: string, onDone?: () => void) {
  const refresh = useRefreshTickets();
  return useMutation({
    mutationFn: (body: object | void) =>
      api(`/tickets/${ticketId}/${step}`, { method: 'POST', body: body ?? {} }),
    onSuccess: async () => {
      await refresh();
      onDone?.();
    },
  });
}

interface SaveReport {
  input: ServiceReportInput;
  /** What is in the form, to show it again while it waits for the internet. */
  values: ReportFormValues;
  isFinishing: boolean;
  /** The report is safe, on the server or on this phone, also when finishing fails after it. */
  onSaved: () => void;
}

/** Gives false when the report waits on this phone. It can only be finished with internet. */
export function useSaveReport({ id: ticketId, ticketNo, asset }: TicketDetail) {
  const { id: userId } = useUser();
  const refresh = useRefreshTickets();
  return useMutation({
    mutationFn: async ({ input, values, isFinishing, onSaved }: SaveReport) => {
      const title = `${asset.name}, ${ticketNo}`;
      const isSent = await outbox.saveReport({ userId, ticketId, title, input, values });
      onSaved();
      if (isFinishing && isSent)
        await api(`/tickets/${ticketId}/resolve`, { method: 'POST', body: {} });
      return isSent;
    },
    onSettled: () => refresh(),
  });
}

export const photoPath = (ticketId: string, photoId: string) =>
  `/tickets/${ticketId}/photos/${photoId}`;

/** Null: the ticket is safe on this phone and goes to the server by itself. */
export function useRaiseTicket() {
  const { id: userId } = useUser();
  const refresh = useRefreshTickets();
  return useMutation({
    mutationFn: (ticket: Omit<NewTicket, 'userId'>) => outbox.raiseTicket({ ...ticket, userId }),
    onSuccess: () => void refresh(),
  });
}
