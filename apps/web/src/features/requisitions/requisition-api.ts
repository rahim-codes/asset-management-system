import type { IssueOption, RequisitionRow } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export const REQUISITIONS_PATH = '/requisitions';
export const requisitionPage = (requisitionNo: string) =>
  `/requisition/${encodeURIComponent(requisitionNo)}`;

export const useRequisition = (requisitionNo: string) =>
  useQuery({
    queryKey: [REQUISITIONS_PATH, 'one', requisitionNo],
    queryFn: () => api<RequisitionRow>(`${REQUISITIONS_PATH}/${encodeURIComponent(requisitionNo)}`),
  });

export const useIssueOptions = (id: string) =>
  useQuery({
    queryKey: [REQUISITIONS_PATH, 'assets', id],
    queryFn: () => api<IssueOption[]>(`${REQUISITIONS_PATH}/${id}/assets`),
  });
