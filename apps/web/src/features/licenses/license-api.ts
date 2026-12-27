import type { LicenseDetail } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALERTS_PATH } from '@/features/parts-stock/stock-api';
import { api } from '@/lib/api-client';

export const LICENSES_PATH = '/licenses';
export const licensePage = (id: string) => `/licenses/${id}`;

export const useLicense = (id: string) =>
  useQuery({
    queryKey: [LICENSES_PATH, 'one', id],
    queryFn: () => api<LicenseDetail>(`${LICENSES_PATH}/${id}`),
  });

export function useLicenseStep<Result = void>(
  path: string,
  { method = 'POST', onDone }: { method?: 'POST' | 'PUT'; onDone?: (result: Result) => void } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: object | void) => api<Result>(path, { method, body: body ?? {} }),
    onSuccess: async (result) => {
      await Promise.all(
        [LICENSES_PATH, ALERTS_PATH].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
      onDone?.(result);
    },
  });
}
