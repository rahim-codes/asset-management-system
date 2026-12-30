import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api-client';
import { PICTURE } from './query';

/** What no work in this app changes. */
const STABLE = ['session', 'master', PICTURE];

/** One change touches many lists: a ticket also changes its asset, the store and Home. */
export function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      predicate: ({ queryKey }) => !STABLE.includes(String(queryKey[0])),
    });
}

/** Sends one step of some work and loads the lists again. */
export function useStep<Result = void>(path: string, onDone?: (result: Result) => void) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: object | void) => api<Result>(path, { method: 'POST', body: body ?? {} }),
    onSuccess: async (result) => {
      await refresh();
      onDone?.(result);
    },
  });
}
