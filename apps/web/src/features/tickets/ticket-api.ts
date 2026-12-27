import type { TicketDetail, TicketPerson, TicketPhotoType } from '@ams/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ASSETS_PATH } from '@/features/assets/asset-api';
import { GATE_PASS_PATH, VENDOR_PATH } from '@/features/gate-pass/gate-pass-api';
import { ALERTS_PATH, STOCK_PATH } from '@/features/parts-stock/stock-api';
import { api } from '@/lib/api-client';
import { resizeImage } from '@/lib/resize-image';

export const TICKETS_PATH = '/tickets';
export const REPORTS_PATH = '/service-reports';

export const ticketPage = (ticketNo: string) => `${TICKETS_PATH}/${encodeURIComponent(ticketNo)}`;
export const reportPage = (reportNo: string) => `${REPORTS_PATH}/${encodeURIComponent(reportNo)}`;
export const newTicketPage = (assetCode?: string) =>
  `${TICKETS_PATH}/new${assetCode ? `?asset=${encodeURIComponent(assetCode)}` : ''}`;

export const useTicket = (ticketNo: string) =>
  useQuery({
    queryKey: [TICKETS_PATH, ticketNo],
    queryFn: () => api<TicketDetail>(ticketPage(ticketNo)),
  });

export const useTechnicians = (enabled = true) =>
  useQuery({
    queryKey: ['technicians'],
    queryFn: () => api<TicketPerson[]>(`${TICKETS_PATH}/technicians`),
    enabled,
  });

/** A ticket changes the board, its report, the asset, the store and the gate passes. */
export function useRefreshTickets() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        [TICKETS_PATH],
        [`${TICKETS_PATH}/board`],
        [`${TICKETS_PATH}/closed`],
        [REPORTS_PATH],
        [ASSETS_PATH],
        [STOCK_PATH],
        [GATE_PASS_PATH],
        [VENDOR_PATH],
        [ALERTS_PATH],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

/** Sends one step of the workflow, for example useTicketStep(id, 'start'). */
export function useTicketStep(ticketId: string, step: string, onDone?: () => void) {
  const refresh = useRefreshTickets();
  return useMutation({
    mutationFn: (body: object | void) =>
      api(`${TICKETS_PATH}/${ticketId}/${step}`, { method: 'POST', body: body ?? {} }),
    onSuccess: async () => {
      await refresh();
      onDone?.();
    },
  });
}

export const photoPath = (ticketId: string, photoId: string) =>
  `${TICKETS_PATH}/${ticketId}/photos/${photoId}`;

export async function uploadTicketPhoto(ticketId: string, type: TicketPhotoType, file: File) {
  const body = new FormData();
  body.append('type', type);
  body.append('file', await resizeImage(file));
  await api(`${TICKETS_PATH}/${ticketId}/photos`, { method: 'POST', body });
}
