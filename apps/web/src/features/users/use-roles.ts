import type { RoleInput, RoleSummary } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

const PATH = '/roles';

export const useRoles = () =>
  useQuery({ queryKey: [PATH], queryFn: () => api<RoleSummary[]>(PATH) });

/** Creates a role, or changes the one with `id`. */
export function useSaveRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: RoleInput }) =>
      id
        ? api<RoleSummary>(`${PATH}/${id}`, { method: 'PUT', body: input })
        : api<RoleSummary>(PATH, { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PATH] }),
  });
}

export function useDeleteRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${PATH}/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PATH] }),
  });
}
