import {
  reportDefinition,
  type PermissionAction,
  type ReportFilter,
  type ReportKey,
  type ReportResult,
} from '@ams/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useCan } from '@/features/auth/use-session';
import { api } from '@/lib/api-client';

export const REPORTS_PATH = '/reports';

/** Empty texts are filters that are not set. */
export type FilterValues = { [name in keyof ReportFilter]?: string };

export const toParams = (filter: FilterValues) =>
  new URLSearchParams(Object.entries(filter).filter(([, value]) => value));

export function useReport(key: ReportKey, filter: FilterValues) {
  const params = toParams(filter).toString();
  // The API answers in the language of the user.
  const locale = useLocale();
  return useQuery({
    queryKey: [REPORTS_PATH, key, params, locale],
    queryFn: () => api<ReportResult>(`${REPORTS_PATH}/${key}?${params}`),
    placeholderData: keepPreviousData,
    // Other people work on the tickets, so an old answer is not kept.
    staleTime: 0,
  });
}

/** The same rule as in the API: the module of the report, and repair costs on top. */
export function useMayReport() {
  const can = useCan();
  return (key: ReportKey, action: Extract<PermissionAction, 'view' | 'export' | 'print'>) => {
    const { module, showsRepairCost } = reportDefinition(key);
    return can(`${module}.${action}`) && (!showsRepairCost || can('service_reports.view'));
  };
}
