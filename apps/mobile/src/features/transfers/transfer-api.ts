import type { TransferList, TransferRow } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { api } from '@/lib/api-client';
import { EVERY_MINUTE } from '@/lib/query';

const TRANSFERS = 'transfers';
export const TRANSFERS_PATH = '/transfers';

export const newTransferPage = (asset: string): Href => ({
  pathname: '/transfer/new',
  params: { asset },
});

/** What this user must approve or confirm. Everybody can get an asset, so everybody may ask. */
export const useWaitingTransfers = () =>
  useQuery({
    queryKey: [TRANSFERS, 'waiting'],
    queryFn: () => api<TransferRow[]>(`${TRANSFERS_PATH}/waiting`),
    refetchInterval: EVERY_MINUTE,
  });

export const useTransfers = (status: 'PENDING' | 'APPROVED' | 'DONE') =>
  useQuery({
    queryKey: [TRANSFERS, 'list', status],
    queryFn: () => api<TransferList>(`${TRANSFERS_PATH}?pageSize=50&status=${status}`),
  });
