import type {
  AuditItemFilter,
  AuditItemList,
  PhysicalAuditList,
  PhysicalAuditRow,
} from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { useUser } from '@/features/auth/session';
import { outbox, type WaitingScan } from '@/features/offline/outbox';
import { api } from '@/lib/api-client';

const AUDITS = 'audits';
export const ITEMS_SHOWN = 100;

export const auditPage = (auditNo: string): Href => ({
  pathname: '/audit/[auditNo]',
  params: { auditNo },
});

export const useAudits = (status: 'OPEN' | 'CLOSED') =>
  useQuery({
    queryKey: [AUDITS, 'list', status],
    queryFn: () => api<PhysicalAuditList>(`/physical-audits?pageSize=50&status=${status}`),
  });

export const useAudit = (auditNo: string) =>
  useQuery({
    queryKey: [AUDITS, auditNo],
    queryFn: () => api<PhysicalAuditRow>(`/physical-audits/${encodeURIComponent(auditNo)}`),
  });

export const useAuditItems = (auditNo: string, result: AuditItemFilter, search: string) =>
  useQuery({
    queryKey: [AUDITS, auditNo, 'items', result, search],
    queryFn: () => {
      const query = new URLSearchParams({ result, search, pageSize: String(ITEMS_SHOWN) });
      return api<AuditItemList>(`/physical-audits/${encodeURIComponent(auditNo)}/items?${query}`);
    },
  });

/** Gives null when the scan waits on this phone. */
export function useAuditScan({ id: auditId, auditNo }: PhysicalAuditRow) {
  const queryClient = useQueryClient();
  const { id: userId } = useUser();
  return useMutation({
    mutationFn: (input: WaitingScan['input']) =>
      outbox.scan({ userId, auditId, auditNo, title: `${input.code}, ${auditNo}`, input }),
    // The next scan does not wait for the new numbers.
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: [AUDITS] }),
  });
}
