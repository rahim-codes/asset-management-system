import type { AssetList } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { ASSETS_PATH } from '@/features/assets/asset-api';
import { api } from '@/lib/api-client';

/** Longer lists would not fit in the address of the page. */
export const MAX_LINKED_STICKERS = 100;
/** The API accepts as many in one print. */
export const MAX_STICKERS = 500;

export interface StickerAsset {
  assetCode: string;
  name: string;
}

/** The chosen assets, starting with those in ?codes= of the address. They stay while searching. */
export function useChosenAssets() {
  const codes = useSearchParams().get('codes') ?? '';
  const { data } = useQuery({
    queryKey: [ASSETS_PATH, 'codes', codes],
    queryFn: () =>
      api<AssetList>(
        `${ASSETS_PATH}?${new URLSearchParams({ codes, pageSize: String(MAX_LINKED_STICKERS) })}`,
      ),
    enabled: codes !== '',
  });
  // Null until the person changes something.
  const [changed, setChanged] = useState<StickerAsset[] | null>(null);
  const linked = codes ? (data?.items ?? []) : [];
  const chosen: StickerAsset[] =
    changed ?? [...linked].sort((a, b) => a.assetCode.localeCompare(b.assetCode));

  const isChosen = (code: string) => chosen.some(({ assetCode }) => assetCode === code);
  return {
    chosen,
    isChosen,
    toggle: (asset: StickerAsset) =>
      setChanged(
        isChosen(asset.assetCode)
          ? chosen.filter(({ assetCode }) => assetCode !== asset.assetCode)
          : [...chosen, asset].slice(0, MAX_STICKERS),
      ),
    addAll: (assets: StickerAsset[]) =>
      setChanged(
        [...chosen, ...assets.filter(({ assetCode }) => !isChosen(assetCode))].slice(
          0,
          MAX_STICKERS,
        ),
      ),
    clear: () => setChanged([]),
  };
}
