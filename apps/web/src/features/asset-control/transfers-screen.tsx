'use client';

import {
  TRANSFER_STATUSES,
  type TransferList,
  type TransferRow,
  type TransferStatus,
} from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { useCan } from '@/features/auth/use-session';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { AssetCell } from './asset-cell';
import { transferPage, TRANSFERS_PATH } from './control-api';
import { TransferDialog } from './transfer-dialog';
import { TransferActions, TransferStatusBadge, usePlaceText } from './transfer-parts';
import { TransferTabs } from './transfer-tabs';

export function TransfersScreen() {
  const t = useTranslations('transfer');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const placeText = usePlaceText();
  const [status, setStatus] = useState<TransferStatus | ''>('');
  const [isAdding, setIsAdding] = useState(false);
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    TransferRow,
    TransferList
  >(TRANSFERS_PATH, { status });

  const columns: Column<TransferRow>[] = [
    {
      key: 'no',
      header: t('number'),
      render: ({ transferNo, createdAt }) => (
        <span className="whitespace-nowrap">
          <Link href={transferPage(transferNo)} className="font-semibold text-brand-ink underline">
            {transferNo}
          </Link>
          <span className="block text-sm text-ink-muted">{formatDate(createdAt)}</span>
        </span>
      ),
    },
    { key: 'asset', header: ta('asset'), render: ({ asset }) => <AssetCell {...asset} /> },
    {
      key: 'from',
      header: t('from'),
      render: ({ from }) => <span className="block min-w-28">{placeText(from)}</span>,
    },
    {
      key: 'to',
      header: t('to'),
      render: ({ to }) => <b className="block min-w-28">{placeText(to)}</b>,
    },
    {
      key: 'status',
      header: ta('status'),
      render: (row) => <TransferStatusBadge status={row.status} />,
    },
    { key: 'actions', header: '', render: (row) => <TransferActions transfer={row} /> },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={
          can('transfer.add') && <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>
        }
      />
      <TransferTabs />
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            resetPage();
          }}
          options={(['', ...TRANSFER_STATUSES] as const).map((value) => ({
            value,
            label: value
              ? `${t(`statuses.${value}`)} ${data?.counts[value] ?? ''}`.trim()
              : tc('all'),
          }))}
        />
        <div className="max-w-md">
          <TextField
            type="search"
            label={tc('search')}
            placeholder={t('searchHint')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
      {isAdding && <TransferDialog onClose={() => setIsAdding(false)} />}
    </>
  );
}
