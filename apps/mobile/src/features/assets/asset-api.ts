import type { AssetDetail, AssetRepairs } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export const ASSETS = 'assets';

export const useAsset = (code: string, enabled: boolean) =>
  useQuery({
    queryKey: [ASSETS, code],
    queryFn: () => api<AssetDetail>(`/assets/${encodeURIComponent(code)}`),
    enabled,
  });

export const useAssetRepairs = (assetId: string) =>
  useQuery({
    queryKey: [ASSETS, assetId, 'repairs'],
    queryFn: () => api<AssetRepairs>(`/assets/${assetId}/repairs`),
  });
