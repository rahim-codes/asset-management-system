import { ApiError, type PermissionKey, type PreferencesInput, type SessionUser } from '@ams/shared';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { outbox } from '@/features/offline/outbox';
import { forgetQueries } from '@/features/offline/query-cache';
import { reportDrafts } from '@/features/offline/report-drafts';
import { usePreferences } from '@/features/preferences/preferences-provider';
import { api, endSession, listenForSessionEnd } from '@/lib/api-client';
import { readTokens } from '@/lib/tokens';

/** What the phone knew the last time opens the app. The server is asked again right away. */
export const SESSION_KEY = ['session'];

/** Null: nobody is signed in. Without internet it throws, because then we can not know. */
async function loadSession(): Promise<SessionUser | null> {
  if (!(await readTokens())) return null;
  try {
    return await api<SessionUser>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') return null;
    throw error;
  }
}

/** Another person may use this phone next, so nothing of the old user stays. */
function forgetUser(queryClient: QueryClient) {
  queryClient.setQueryData(SESSION_KEY, null);
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== SESSION_KEY[0] });
  forgetQueries().catch(() => undefined);
}

export const useSession = () =>
  useQuery({
    queryKey: SESSION_KEY,
    queryFn: loadSession,
    staleTime: Infinity,
    // Or the screen that reports a failed check would start the next one by appearing.
    retryOnMount: false,
  });

/** For screens that only open after sign-in. */
export function useUser(): SessionUser {
  const { data } = useSession();
  if (!data) throw new Error('useUser needs a signed-in user.');
  return data;
}

/** Hides what a user may not do. The API checks the same permission again. */
export function useCan() {
  const { permissions } = useUser();
  return (...anyOf: PermissionKey[]) => anyOf.some((key) => permissions.includes(key));
}

export function useWatchSessionEnd() {
  const queryClient = useQueryClient();
  useEffect(() => listenForSessionEnd(() => forgetUser(queryClient)), [queryClient]);
}

/** Call after a successful sign-in. Uses the language and theme saved in the account. */
export function useEnterApp() {
  const queryClient = useQueryClient();
  const { apply } = usePreferences();
  return (user: SessionUser) => {
    apply({ locale: user.locale, theme: user.theme });
    queryClient.setQueryData(SESSION_KEY, user);
  };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const user = queryClient.getQueryData<SessionUser | null>(SESSION_KEY);
      if (user) await Promise.allSettled([outbox.forget(user.id), reportDrafts.forget(user.id)]);
      await endSession();
    },
    onSettled: () => forgetUser(queryClient),
  });
}

/** Changes language or theme now, and saves it in the account. */
export function useSavePreferences() {
  const queryClient = useQueryClient();
  const { apply } = usePreferences();
  return (input: PreferencesInput) => {
    apply(input);
    queryClient.setQueryData<SessionUser | null>(
      SESSION_KEY,
      (user) => user && { ...user, ...input },
    );
    // The screen has already changed. A failed save only means other devices keep the old choice.
    api('/auth/me/preferences', { method: 'PATCH', body: input }).catch(() => undefined);
  };
}
