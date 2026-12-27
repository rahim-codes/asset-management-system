import type { PermissionKey, PreferencesInput, SessionUser } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { homePathFor } from '@/components/layout/nav-items';
import { api } from '@/lib/api-client';
import { applyTheme, saveLocaleCookie } from '@/lib/preferences';

const SESSION_KEY = ['session'];

/** The signed-in user, or an error with code UNAUTHENTICATED. */
export const useSession = () =>
  useQuery({ queryKey: SESSION_KEY, queryFn: () => api<SessionUser>('/auth/me') });

/** Hides what a user may not do. The API checks the same permission again. */
export function useCan() {
  const { data: user } = useSession();
  return (...anyOf: PermissionKey[]) => anyOf.some((key) => user?.permissions.includes(key));
}

export const useIsSuperAdmin = () => useSession().data?.role.key === 'SUPER_ADMIN';

/** Call after a successful sign-in. Uses the language and theme saved in the account. */
export function useEnterApp() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return (user: SessionUser) => {
    queryClient.setQueryData(SESSION_KEY, user);
    saveLocaleCookie(user.locale);
    applyTheme(user.theme);
    router.replace(homePathFor(user));
    router.refresh();
  };
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      // Another person may use this computer next.
      queryClient.clear();
      router.replace('/login');
    },
  });
}

/** Changes language or theme now, and saves it in the account when somebody is signed in. */
export function usePreferences() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return (input: PreferencesInput) => {
    if (input.theme) applyTheme(input.theme);
    if (input.locale) {
      saveLocaleCookie(input.locale);
      router.refresh();
    }
    if (!queryClient.getQueryData(SESSION_KEY)) return;
    queryClient.setQueryData<SessionUser>(SESSION_KEY, (user) => user && { ...user, ...input });
    // The screen has already changed. A failed save only means other devices keep the old choice.
    api('/auth/me/preferences', { method: 'PATCH', body: input })
      // The API writes the names in reports, so they are asked again in the new language.
      .then(() => input.locale && queryClient.invalidateQueries({ queryKey: ['/reports'] }))
      .catch(() => undefined);
  };
}
