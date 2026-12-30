import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';
import { useSession, useUser } from '@/features/auth/session';
import { useRefreshTickets } from '@/features/tickets/ticket-api';
import { useIsOnline } from '@/lib/connection';
import { outbox } from './outbox';

const TRY_EVERY_MS = 30_000;

export function useWaitingItems() {
  const { id } = useUser();
  return outbox.useItems().filter(({ userId }) => userId === id);
}

/** Sends what waits: at the start, when the internet or the user comes back, and now and then. */
export function useOutboxSender() {
  const { data: user } = useSession();
  const queryClient = useQueryClient();
  const refresh = useRefreshTickets();
  const isOnline = useIsOnline();
  const userId = user && !user.mustChangePassword ? user.id : null;

  const sendAll = useEffectEvent(async () => {
    if (userId && (await outbox.sendAll(userId)) > 0) await refresh();
  });
  const onTimer = useEffectEvent(() => {
    void sendAll();
    // Also finds out that the internet is back.
    if (!isOnline) void queryClient.refetchQueries({ type: 'active' });
  });

  useEffect(() => {
    if (isOnline) void sendAll();
  }, [userId, isOnline]);
  useEffect(() => {
    const timer = setInterval(() => onTimer(), TRY_EVERY_MS);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sendAll();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
}
