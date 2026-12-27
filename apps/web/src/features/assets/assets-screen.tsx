'use client';

import type { AssetList, AssetRow, AssetStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { AssetCode } from '@/components/brand/asset-code';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { buttonStyles } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select-field';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { useCan } from '@/features/auth/use-session';
import { ExportButton } from '@/features/reports/export-button';
import { useMasterOptions } from '@/features/setup/use-master';
import { formatMoney, formatMonth, today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { assetPage, ASSETS_PATH } from './asset-api';
import { StatusBadge } from './status-badge';

/** Statuses of each tab. The design counts lost assets with the damaged ones. */
const TABS = {
  all: [],
  active: ['ACTIVE'],
  inStock: ['IN_STOCK'],
  underRepair: ['UNDER_REPAIR'],
  damaged: ['DAMAGED', 'LOST'],
  scrapped: ['SCRAPPED'],
} as const satisfies Record<string, readonly AssetStatus[]>;
type Tab = keyof typeof TABS;

export function AssetsScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const can = useCan();
  const { data: departments = [] } = useMasterOptions('departments');
  const [departmentId, setDepartmentId] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    AssetRow,
    AssetList
  >(ASSETS_PATH, { departmentId, status: TABS[tab].join(',') });

  const countOf = (key: Tab) => {
    const counts = data?.statusCounts;
    if (!counts) return 0;
    const statuses: readonly AssetStatus[] = TABS[key];
    return (
      statuses.length ? statuses.map((status) => counts[status]) : Object.values(counts)
    ).reduce((sum, count) => sum + count, 0);
  };
  const tabNames: Record<Tab, string> = {
    all: t('common.all'),
    active: t('assetStatus.ACTIVE'),
    inStock: t('assetStatus.IN_STOCK'),
    underRepair: t('assetStatus.UNDER_REPAIR'),
    damaged: t('assets.damagedOrLost'),
    scrapped: t('assetStatus.SCRAPPED'),
  };

  const columns: Column<AssetRow>[] = [
    {
      key: 'asset',
      header: t('assets.asset'),
      render: (asset) => (
        <>
          <Link href={assetPage(asset.assetCode)} className="font-semibold underline">
            {asset.name}
          </Link>
          <span className="block text-sm text-ink-muted">
            {[asset.brand, asset.model].filter(Boolean).join(', ')}
          </span>
        </>
      ),
    },
    {
      key: 'code',
      header: t('assets.code'),
      render: (asset) => <AssetCode code={asset.assetCode} />,
    },
    {
      key: 'department',
      header: t('common.department'),
      render: (asset) => asset.department.name,
    },
    {
      key: 'place',
      header: t('assets.place'),
      render: (asset) => asset.employee?.name ?? asset.location?.name ?? '',
    },
    {
      key: 'price',
      header: t('assets.price'),
      align: 'right',
      render: (asset) => asset.purchasePrice && formatMoney(asset.purchasePrice),
    },
    {
      key: 'warranty',
      header: t('assets.warranty'),
      render: ({ warrantyEnd }) =>
        warrantyEnd &&
        t(warrantyEnd < today() ? 'assets.warrantyEnded' : 'assets.warrantyEnds', {
          date: formatMonth(warrantyEnd),
        }),
    },
    {
      key: 'status',
      header: t('assets.status'),
      render: (asset) => <StatusBadge status={asset.status} />,
    },
  ];

  return (
    <>
      <PageHeader
        title={t('assets.title')}
        description={
          data && t('assets.summary', { total: countOf('all'), departments: data.departmentCount })
        }
        actions={
          <>
            <ExportButton reports={['asset-list']} filter={{ departmentId }} />
            {can('assets.add') && (
              <Link href="/assets/import" className={buttonStyles({ variant: 'outline' })}>
                {t('assets.import')}
              </Link>
            )}
            {can('stickers.view') && (
              <Link href="/stickers" className={buttonStyles({ variant: 'outline' })}>
                {t('assets.printStickers')}
              </Link>
            )}
            {can('assets.add') && (
              <Link href="/assets/new" className={buttonStyles()}>
                {t('assets.add')}
              </Link>
            )}
          </>
        }
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-[2fr_1fr]">
        <TextField
          type="search"
          label={t('common.search')}
          placeholder={t('assets.searchHint')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SelectField
          label={t('common.department')}
          placeholder={t('common.all')}
          value={departmentId}
          options={departments.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(event) => {
            setDepartmentId(event.target.value);
            resetPage();
          }}
        />
      </div>
      <div className="mb-5">
        <FilterTabs
          label={t('assets.status')}
          value={tab}
          options={(Object.keys(TABS) as Tab[]).map((key) => ({
            value: key,
            label: `${tabNames[key]} ${countOf(key).toLocaleString('en-IN')}`,
          }))}
          onChange={(value) => {
            setTab(value);
            resetPage();
          }}
        />
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
    </>
  );
}
