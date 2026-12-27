import type { LoanList, TicketAssetOption, TransferRow } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRefreshTickets } from '@/features/tickets/ticket-api';
import { api } from '@/lib/api-client';

export const TRANSFERS_PATH = '/transfers';
export const STANDBY_PATH = '/standby';
export const CLEARANCE_PATH = '/clearance';
export const SCRAPS_PATH = '/scraps';

export const transferPage = (transferNo: string) => `/transfer/${encodeURIComponent(transferNo)}`;
export const clearancePage = (employeeId: string) => `/transfer/clearance?employee=${employeeId}`;

export const useTransfer = (transferNo: string) =>
  useQuery({
    queryKey: [TRANSFERS_PATH, 'one', transferNo],
    queryFn: () => api<TransferRow>(`${TRANSFERS_PATH}/${encodeURIComponent(transferNo)}`),
  });

/** Transfers this user must approve or confirm. */
export const useWaitingTransfers = () =>
  useQuery({
    queryKey: [TRANSFERS_PATH, 'waiting'],
    queryFn: () => api<TransferRow[]>(`${TRANSFERS_PATH}/waiting`),
  });

export const useStandbyOf = (ticketId: string, enabled: boolean) =>
  useQuery({
    queryKey: [STANDBY_PATH, 'ticket', ticketId],
    queryFn: () => api<LoanList>(`${STANDBY_PATH}?ticketId=${ticketId}`),
    enabled,
  });

export const useStandbyAssets = (ticketId: string) =>
  useQuery({
    queryKey: [STANDBY_PATH, 'assets', ticketId],
    queryFn: () => api<TicketAssetOption[]>(`${STANDBY_PATH}/assets?ticketId=${ticketId}`),
  });

/** Moving an asset changes the same screens as a ticket does, and these. */
export function useRefreshControl() {
  const queryClient = useQueryClient();
  const refreshTickets = useRefreshTickets();
  return () =>
    Promise.all([
      refreshTickets(),
      ...[
        TRANSFERS_PATH,
        STANDBY_PATH,
        CLEARANCE_PATH,
        SCRAPS_PATH,
        '/requisitions',
        '/dashboard',
      ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    ]);
}

/** Sends something and loads the lists again. */
export function useControlStep<Result = void>(
  path: string,
  { method = 'POST', onDone }: { method?: 'POST' | 'PUT'; onDone?: (result: Result) => void } = {},
) {
  const refresh = useRefreshControl();
  return useMutation({
    mutationFn: (body: object | void) => api<Result>(path, { method, body: body ?? {} }),
    onSuccess: async (result) => {
      await refresh();
      onDone?.(result);
    },
  });
}
