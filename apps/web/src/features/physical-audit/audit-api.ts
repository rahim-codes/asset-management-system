import type { PhysicalAuditRow } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export const AUDITS_PATH = '/physical-audits';
export const auditPage = (auditNo: string) => `/audit/${encodeURIComponent(auditNo)}`;
export const auditPath = (auditNo: string) => `${AUDITS_PATH}/${encodeURIComponent(auditNo)}`;

export const usePhysicalAudit = (auditNo: string) =>
  useQuery({
    queryKey: [auditPath(auditNo), 'one'],
    queryFn: () => api<PhysicalAuditRow>(auditPath(auditNo)),
  });

/** Sends something and loads everything about audits again. */
export function useAuditStep<Input extends object | void, Result = void>(
  path: string,
  onDone?: (result: Result) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Input) => api<Result>(path, { method: 'POST', body: body ?? {} }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => String(queryKey[0]).startsWith(AUDITS_PATH),
      });
      onDone?.(result);
    },
  });
}
