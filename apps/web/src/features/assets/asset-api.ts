import type { AssetDetail, AssetDocumentType } from '@ams/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { resizeImage } from '@/lib/resize-image';

export const ASSETS_PATH = '/assets';

export const assetPage = (code: string) => `/assets/${encodeURIComponent(code)}`;
export const stickerPage = (codes: string[]) => `/stickers?codes=${codes.join(',')}`;

/** Address inside the QR code. NEXT_PUBLIC_WEB_URL keeps it the same on every computer. */
export const assetUrl = (code: string) =>
  `${process.env.NEXT_PUBLIC_WEB_URL ?? window.location.origin}${assetPage(code)}`;

export const useAsset = (code: string) =>
  useQuery({
    queryKey: [ASSETS_PATH, code],
    queryFn: () => api<AssetDetail>(assetPage(code)),
  });

/** Every list and page that shows assets loads again. */
export function useRefreshAssets() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [ASSETS_PATH] });
}

export const documentPath = (assetId: string, documentId: string) =>
  `${ASSETS_PATH}/${assetId}/documents/${documentId}`;

export async function uploadDocument(assetId: string, type: AssetDocumentType, file: File) {
  const body = new FormData();
  body.append('type', type);
  body.append('file', await resizeImage(file));
  await api(`${ASSETS_PATH}/${assetId}/documents`, { method: 'POST', body });
}
