import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AlertCounts, StockMoveRow, StockOption } from '@ams/shared';
import { useCan } from '@/features/auth/use-session';
import { api } from '@/lib/api-client';

export const STOCK_PATH = '/parts-stock';
export const ALERTS_PATH = '/alerts';

const EVERY_MINUTE = 60_000;

/** Parts a technician can take, with how many are there. */
export const useStockOptions = () =>
  useQuery({
    queryKey: [STOCK_PATH, 'options'],
    queryFn: () => api<StockOption[]>(`${STOCK_PATH}/options`),
  });

/** The moves of one part, or of today. */
export const useStockMoves = (partId?: string) =>
  useQuery({
    queryKey: [STOCK_PATH, 'moves', partId ?? 'today'],
    queryFn: () =>
      api<StockMoveRow[]>(`${STOCK_PATH}/${partId ? `parts/${partId}/moves` : 'moves'}`),
  });

/** What waits for this user: the numbers next to the menu. */
export function useAlerts() {
  const can = useCan();
  return useQuery({
    queryKey: [ALERTS_PATH],
    queryFn: () => api<AlertCounts>(ALERTS_PATH),
    enabled: can(
      'parts_stock.view',
      'gate_pass.view',
      'transfer.view',
      'scrap.view',
      'maintenance.view',
    ),
    refetchInterval: EVERY_MINUTE,
  });
}

export function useRefreshStock() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [STOCK_PATH, ALERTS_PATH, '/master/parts'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}
