import type { ExpiringList, TicketPerson } from '@ams/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ASSETS_PATH } from '@/features/assets/asset-api';
import { ALERTS_PATH } from '@/features/parts-stock/stock-api';
import { api } from '@/lib/api-client';

export const SCHEDULES_PATH = '/maintenance/schedules';
const EXPIRING_PATH = '/maintenance/expiring';

export const useExpiring = (enabled = true) =>
  useQuery({
    queryKey: [EXPIRING_PATH],
    queryFn: () => api<ExpiringList>(EXPIRING_PATH),
    enabled,
  });

export const useServiceTechnicians = () =>
  useQuery({
    queryKey: ['technicians', 'maintenance'],
    queryFn: () => api<TicketPerson[]>('/maintenance/technicians'),
  });

export function useRefreshSchedules() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [SCHEDULES_PATH, ASSETS_PATH, ALERTS_PATH].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );
}
