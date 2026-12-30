import type { TicketPhotoType } from '@ams/shared';
import { api } from '@/lib/api-client';
import { uploadFile } from '@/lib/upload-file';

/** With a key, sending the same photo again adds no second one. */
export async function uploadTicketPhoto(
  ticketId: string,
  type: TicketPhotoType,
  uri: string,
  clientKey?: string,
) {
  const body = new FormData();
  body.append('type', type);
  if (clientKey) body.append('clientKey', clientKey);
  body.append('file', await uploadFile(uri));
  await api(`/tickets/${ticketId}/photos`, { method: 'POST', body });
}
