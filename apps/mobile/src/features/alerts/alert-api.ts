import type { AppAlerts } from '@ams/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { useEffect } from 'react';
import { ticketPage } from '@/features/tickets/ticket-api';
import { api } from '@/lib/api-client';
import { EVERY_MINUTE } from '@/lib/query';

const ALERTS = ['alerts'];

export const useAppAlerts = () =>
  useQuery({
    queryKey: ALERTS,
    queryFn: () => api<AppAlerts>('/my-alerts/app'),
    refetchInterval: EVERY_MINUTE,
  });

/** Whoever leaves the list has read it. Until then the new ones stay marked. */
export function useReadOnLeave() {
  const queryClient = useQueryClient();
  useEffect(
    () => () => {
      api('/my-alerts/app/read', { method: 'POST' }).then(
        () =>
          queryClient.setQueryData<AppAlerts>(
            ALERTS,
            (old) =>
              old && { unread: 0, items: old.items.map((item) => ({ ...item, isRead: true })) },
          ),
        () => undefined,
      );
    },
    [queryClient],
  );
}

/** The screen for a page of the web app. Null when the mobile app has no such screen. */
export function screenOf(path: string | null): Href | null {
  const ticketNo = path && /^\/tickets\/([^/]+)$/.exec(path)?.[1];
  if (ticketNo) return ticketPage(decodeURIComponent(ticketNo));
  // Home shows the ones that wait for this user.
  return path?.startsWith('/transfer/') ? '/' : null;
}
