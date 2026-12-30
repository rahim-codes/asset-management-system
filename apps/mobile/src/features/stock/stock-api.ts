import type { StockList, StockOption } from '@ams/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export const STOCK = 'stock';

/** The parts a technician can take. */
export const stockOptionsQuery = queryOptions({
  queryKey: [STOCK, 'options'],
  queryFn: () => api<StockOption[]>('/parts-stock/options'),
});
export const useStockOptions = () => useQuery(stockOptionsQuery);

export const useRunningLow = () =>
  useQuery({
    queryKey: [STOCK, 'low'],
    queryFn: async () => (await api<StockList>('/parts-stock?pageSize=1')).runningLow,
  });
