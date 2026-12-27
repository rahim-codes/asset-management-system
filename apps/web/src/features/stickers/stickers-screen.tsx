'use client';

import {
  STICKER_MATERIALS,
  STICKER_SIZES,
  type AssetRow,
  type StickerPrint,
  type StickerSize,
} from '@ams/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select-field';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { ASSETS_PATH, assetUrl } from '@/features/assets/asset-api';
import { useCan, useSession } from '@/features/auth/use-session';
import { api } from '@/lib/api-client';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { StickerSheets, stickersPerSheet } from './sticker-sheets';
import { MAX_STICKERS, useChosenAssets } from './use-chosen-assets';

type Settings = Omit<StickerPrint, 'codes'>;

export function StickersScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const canPrint = useCan()('stickers.print');
  const { data: user } = useSession();
  const [settings, setSettings] = useState<Settings>({
    kind: 'QR',
    size: '60x28',
    material: 'POLYESTER',
  });
  const { chosen, isChosen, toggle, addAll, clear } = useChosenAssets();
  const { rows, error, search, setSearch, pagination } = useListQuery<AssetRow>(
    ASSETS_PATH,
    {},
    50,
  );
  const print = useMutation({
    mutationFn: () =>
      api(`${ASSETS_PATH}/stickers/printed`, {
        method: 'POST',
        body: { ...settings, codes: chosen.map(({ assetCode }) => assetCode) },
      }),
    onSuccess: () => window.print(),
  });

  const pages = Math.ceil(chosen.length / stickersPerSheet(settings.size));
  const change = (part: Partial<Settings>) => setSettings((current) => ({ ...current, ...part }));

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('stickers.title')}
          description={
            chosen.length > 0
              ? t('stickers.summary', { count: chosen.length, pages })
              : t('stickers.none')
          }
          actions={
            canPrint && (
              <>
                <Button
                  variant="outline"
                  disabled={chosen.length === 0}
                  isLoading={print.isPending}
                  onClick={() => print.mutate()}
                >
                  {t('stickers.savePdf')}
                </Button>
                <Button
                  disabled={chosen.length === 0}
                  isLoading={print.isPending}
                  onClick={() => print.mutate()}
                >
                  {t('stickers.print')}
                </Button>
              </>
            )
          }
        />
        <div className="mb-5 flex flex-col gap-3">
          {(print.error ?? error) && <Alert>{errorMessage(print.error ?? error)}</Alert>}
          <LocalAddressWarning />
          {canPrint && <p className="text-sm text-ink-muted">{t('stickers.pdfHint')}</p>}
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] print:block">
        <div className="flex flex-col gap-5 print:hidden">
          <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
            <h2 className="text-lg font-bold">{t('stickers.settings')}</h2>
            <FilterTabs
              label={t('stickers.kind')}
              value={settings.kind}
              options={[
                { value: 'QR', label: t('stickers.qr') },
                { value: 'BARCODE', label: t('stickers.barcode') },
              ]}
              onChange={(kind) => change({ kind })}
            />
            <SelectField
              label={t('stickers.size')}
              value={settings.size}
              options={Object.entries(STICKER_SIZES).map(([value, size]) => ({
                value,
                label: t('stickers.sizeOption', size),
              }))}
              onChange={(event) => change({ size: event.target.value as StickerSize })}
            />
            <SelectField
              label={t('stickers.material')}
              value={settings.material}
              options={STICKER_MATERIALS.map((value) => ({
                value,
                label: t(`stickers.materials.${value}`),
              }))}
              hint={t(`stickers.materialHints.${settings.material}`)}
              onChange={(event) => change({ material: event.target.value as Settings['material'] })}
            />
          </section>
          <section className="rounded-lg bg-surface p-5">
            <h2 className="mb-3 text-lg font-bold">{t('stickers.choose')}</h2>
            <TextField
              type="search"
              label={t('common.search')}
              placeholder={t('assets.searchHint')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="my-3 flex justify-between">
              <Button
                variant="link"
                size="inline"
                disabled={!rows?.length}
                onClick={() => rows && addAll(rows)}
              >
                {t('stickers.chooseShown')}
              </Button>
              <Button variant="link" size="inline" onClick={clear}>
                {t('stickers.clear')}
              </Button>
            </div>
            <ul className="max-h-[32rem] overflow-y-auto">
              {rows?.map((asset) => (
                <li
                  key={asset.id}
                  className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-0"
                >
                  <Checkbox
                    label={asset.name}
                    checked={isChosen(asset.assetCode)}
                    onChange={() => toggle(asset)}
                  />
                  <span className="text-sm font-bold whitespace-nowrap">{asset.assetCode}</span>
                </li>
              ))}
              {rows?.length === 0 && (
                <li className="py-2 text-[15px] text-ink-muted">{t('common.nothingFound')}</li>
              )}
            </ul>
            <Pagination {...pagination} />
            {chosen.length >= MAX_STICKERS && (
              <p className="mt-3 text-sm text-danger-ink">
                {t('stickers.limit', { max: MAX_STICKERS })}
              </p>
            )}
          </section>
        </div>
        <StickerSheets
          assets={chosen}
          companyName={user?.company.name ?? ''}
          kind={settings.kind}
          size={settings.size}
        />
      </div>
    </>
  );
}

const noChanges = () => () => undefined;

/** A sticker stays on the asset for years, so its address must be the real one. */
function LocalAddressWarning() {
  const t = useTranslations('stickers');
  const isLocal = useSyncExternalStore(
    noChanges,
    () => ['localhost', '127.0.0.1'].includes(new URL(assetUrl('')).hostname),
    () => false,
  );
  return isLocal ? <Alert>{t('localWarning')}</Alert> : null;
}
