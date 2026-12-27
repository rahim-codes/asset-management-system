'use client';

import type { AssetAssignmentRow, AssetDetail } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { AssetCode } from '@/components/brand/asset-code';
import { QrCode } from '@/components/brand/qr-code';
import { Alert } from '@/components/ui/alert';
import { buttonStyles } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { AssetControlButtons } from '@/features/asset-control/asset-buttons';
import { useCan } from '@/features/auth/use-session';
import { useLocalName } from '@/features/setup/use-master';
import { newTicketPage, ticketPage } from '@/features/tickets/ticket-api';
import { formatDate, formatMoney, today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { assetPage, assetUrl, documentPath, stickerPage, useAsset } from './asset-api';
import { RepairHistory, ReplacementAdvice, useAssetRepairs } from './asset-repairs';
import { AssetFiles } from './asset-files';
import { StatusBadge } from './status-badge';

export function AssetDetailScreen({ code }: { code: string }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const can = useCan();
  const { data: asset, error } = useAsset(code);
  return (
    <>
      <p className="mb-2">
        <Link href="/assets" className={buttonStyles({ variant: 'link', size: 'inline' })}>
          {t('assets.back')}
        </Link>
      </p>
      {error && (
        <div className="flex flex-col items-start gap-4">
          <Alert>{errorMessage(error)}</Alert>
          {/* After a scan: anybody may tell that a machine is broken, also when it is not theirs. */}
          {can('tickets.add') && (
            <Link href={newTicketPage(code)} className={buttonStyles()}>
              {t('assets.raiseTicket')}
            </Link>
          )}
        </div>
      )}
      {!asset && !error && <p role="status">{t('common.loading')}</p>}
      {asset && <AssetPage asset={asset} />}
    </>
  );
}

function AssetPage({ asset }: { asset: AssetDetail }) {
  const t = useTranslations();
  const can = useCan();
  const openTicket = useAssetRepairs(asset.id).data?.openTickets[0];
  const filesFailed = useSearchParams().get('files') === 'failed';
  const photo = asset.documents.find(({ type }) => type === 'PHOTO');

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{asset.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[15px] text-ink-muted">
            <AssetCode code={asset.assetCode} />
            <StatusBadge status={asset.status} />
            {[asset.department.name, asset.location?.name].filter(Boolean).join(', ')}
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 print:hidden">
          {can('assets.edit') && asset.status !== 'SCRAPPED' && (
            <Link
              href={`${assetPage(asset.assetCode)}/edit`}
              className={buttonStyles({ variant: 'outline' })}
            >
              {t('assets.edit')}
            </Link>
          )}
          {can('tickets.view') && openTicket && (
            <Link href={ticketPage(openTicket)} className={buttonStyles({ variant: 'outline' })}>
              {t('assets.openTicket', { ticketNo: openTicket })}
            </Link>
          )}
          {can('tickets.add') && !openTicket && asset.status !== 'SCRAPPED' && (
            <Link
              href={newTicketPage(asset.assetCode)}
              className={buttonStyles({ variant: 'outline' })}
            >
              {t('assets.raiseTicket')}
            </Link>
          )}
          <AssetControlButtons asset={asset} />
          {can('stickers.print') && (
            <Link href={stickerPage([asset.assetCode])} className={buttonStyles()}>
              {t('assets.printSticker')}
            </Link>
          )}
        </div>
      </header>
      {filesFailed && <Alert>{t('assetForm.filesFailed', { code: asset.assetCode })}</Alert>}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="flex flex-wrap items-center gap-6 rounded-lg bg-surface p-6">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- private file, only for this user
            <img
              src={`/api${documentPath(asset.id, photo.id)}`}
              alt={asset.name}
              className="h-44 max-w-full flex-1 rounded-md object-contain"
            />
          ) : (
            <p className="flex h-44 min-w-40 flex-1 items-center justify-center rounded-md bg-brand-soft text-[15px] text-ink-muted">
              {t('assets.noPhoto')}
            </p>
          )}
          <div className="w-32 text-[15px] text-ink-muted">
            {/* Scanners need an empty white border, also in the dark theme. */}
            <QrCode
              value={assetUrl(asset.assetCode)}
              label={asset.assetCode}
              className="size-32 bg-white p-2"
            />
            <p className="mt-2">{t('assets.scanHint')}</p>
          </div>
        </section>
        <AssetFiles asset={asset} />
      </div>

      <ReplacementAdvice asset={asset} />
      <Information asset={asset} />
      <History rows={asset.assignments} />
      <RepairHistory assetId={asset.id} />
    </div>
  );
}

function Information({ asset }: { asset: AssetDetail }) {
  const t = useTranslations();
  const localName = useLocalName();
  const { data: repairs } = useAssetRepairs(asset.id);
  const { warrantyEnd } = asset;
  const usedBy =
    asset.employee?.name ??
    (asset.status === 'IN_STOCK'
      ? t('assets.nobody')
      : `${asset.department.name}, ${t('assets.shared')}`);
  const rows: [label: string, value: ReactNode][] = [
    [t('assets.category'), localName(asset.category)],
    [t('assets.brand'), asset.brand],
    [t('assets.model'), asset.model],
    [t('assets.serialNo'), asset.serialNo],
    [t('assets.supplier'), asset.supplier?.name],
    [t('assets.purchased'), asset.purchaseDate && formatDate(asset.purchaseDate)],
    [t('assets.price'), asset.purchasePrice && formatMoney(asset.purchasePrice)],
    [
      t('assets.warranty'),
      warrantyEnd &&
        t(warrantyEnd < today() ? 'assets.warrantyEnded' : 'assets.warrantyEnds', {
          date: formatDate(warrantyEnd),
        }),
    ],
    [
      t('assets.amc'),
      asset.amcEnd &&
        [
          t(asset.amcEnd < today() ? 'assets.warrantyEnded' : 'assets.warrantyEnds', {
            date: formatDate(asset.amcEnd),
          }),
          asset.amcSupplier?.name,
        ]
          .filter(Boolean)
          .join(', '),
    ],
    [
      t('assets.currentValue'),
      asset.currentValue !== null &&
        (asset.depreciationRate
          ? t('assets.valueAtRate', {
              value: formatMoney(asset.currentValue),
              rate: Number(asset.depreciationRate),
            })
          : formatMoney(asset.currentValue)),
    ],
    [t('assets.nextService'), asset.nextServiceOn && formatDate(asset.nextServiceOn)],
    [
      t('assets.downtime'),
      repairs && t('assets.downtimeHours', { hours: formatMoney(repairs.downtimeHours) }),
    ],
    [
      t('repairs.totalSoFar'),
      repairs && formatMoney(Number(asset.purchasePrice ?? 0) + Number(repairs.repairCost)),
    ],
    [t('assets.usedBy'), usedBy],
    [t('assets.branch'), asset.branch.name],
    [t('assets.partOf'), asset.parent && <AssetLink {...asset.parent} />],
    [
      t('assets.parts'),
      asset.children.length > 0 && (
        <span className="flex flex-col">
          {asset.children.map((child) => (
            <AssetLink key={child.assetCode} {...child} />
          ))}
        </span>
      ),
    ],
  ];
  return (
    <section className="rounded-lg bg-surface p-6">
      <h2 className="mb-4 text-lg font-bold">{t('assets.information')}</h2>
      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-ink-muted">{label}</dt>
              <dd className="font-semibold break-words">{value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}

function AssetLink({ assetCode, name }: { assetCode: string; name: string }) {
  return (
    <Link href={assetPage(assetCode)} className="text-brand-ink underline">
      {name}
    </Link>
  );
}

function Day({ date }: { date: string }) {
  return <span className="whitespace-nowrap">{formatDate(date)}</span>;
}

function History({ rows }: { rows: AssetAssignmentRow[] }) {
  const t = useTranslations();
  const columns: Column<AssetAssignmentRow>[] = [
    { key: 'from', header: t('assets.from'), render: (row) => <Day date={row.startedAt} /> },
    {
      key: 'to',
      header: t('assets.to'),
      render: (row) => (row.endedAt ? <Day date={row.endedAt} /> : t('assets.now')),
    },
    {
      key: 'department',
      header: t('common.department'),
      render: (row) => row.department.name,
    },
    {
      key: 'location',
      header: t('assets.location'),
      render: (row) => row.location?.name ?? '',
    },
    { key: 'employee', header: t('assets.usedBy'), render: (row) => row.employee?.name ?? '' },
  ];
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">{t('assets.history')}</h2>
      <DataTable columns={columns} rows={rows} />
    </section>
  );
}
