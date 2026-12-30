import type { MasterOption, MasterResource } from '@ams/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useLocale } from 'use-intl';
import { api } from '@/lib/api-client';

/** Active records of a Setup list. */
export const masterOptionsQuery = (resource: MasterResource) =>
  queryOptions({
    queryKey: ['master', resource],
    queryFn: () => api<MasterOption[]>(`/master/${resource}/options`),
  });
export const useMasterOptions = (resource: MasterResource) =>
  useQuery(masterOptionsQuery(resource));

/** The Bangla name in Bangla, when there is one. */
export function useLocalName() {
  const locale = useLocale();
  return (item: { name: string; nameBn?: string | null }) =>
    (locale === 'bn' && item.nameBn) || item.name;
}
