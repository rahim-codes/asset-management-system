import type { MasterOption, MasterResource } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { api } from '@/lib/api-client';

/** Active records of a Setup list, for select boxes anywhere in the app. */
export const useMasterOptions = (resource: MasterResource, enabled = true) =>
  useQuery({
    queryKey: [`/master/${resource}`, 'options'],
    queryFn: () => api<MasterOption[]>(`/master/${resource}/options`),
    enabled,
  });

/** The Bangla name in Bangla, when there is one. */
export function useLocalName() {
  const locale = useLocale();
  return (item: { name: string; nameBn?: string | null }) =>
    (locale === 'bn' && item.nameBn) || item.name;
}
