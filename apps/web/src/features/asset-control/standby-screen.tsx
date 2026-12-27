'use client';

import { LOAN_STATUSES, type LoanList, type LoanRow, type LoanStatus } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { RequisitionTabs } from '@/features/requisitions/requisition-tabs';
import { ticketPage } from '@/features/tickets/ticket-api';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { AssetCell } from './asset-cell';
import { STANDBY_PATH } from './control-api';
import { LoanStatusBadge, TakeBackButton } from './standby-parts';
import { TransferTabs } from './transfer-tabs';

/** FR-31: spare assets people have while theirs is in repair. FR-36: assets lent for some days. */
export function StandbyScreen({ kind }: { kind: 'STANDBY' | 'REQUEST' }) {
  const t = useTranslations('standby');
  const tr = useTranslations('requisition');
  const isStandby = kind === 'STANDBY';
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const errorMessage = useErrorMessage();
  const [status, setStatus] = useState<LoanStatus | ''>('OUT');
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    LoanRow,
    LoanList
  >(STANDBY_PATH, { status, kind });

  const repairColumns: Column<LoanRow>[] = [
    {
      key: 'instead',
      header: t('insteadOf'),
      render: ({ insteadOf }) => insteadOf && <AssetCell {...insteadOf} />,
    },
    {
      key: 'ticket',
      header: t('ticket'),
      render: ({ ticketNo }) =>
        ticketNo && (
          <Link href={ticketPage(ticketNo)} className="whitespace-nowrap underline">
            {ticketNo}
          </Link>
        ),
    },
  ];
  const columns: Column<LoanRow>[] = [
    {
      key: 'asset',
      header: isStandby ? t('spareAsset') : ta('asset'),
      render: ({ asset }) => <AssetCell {...asset} />,
    },
    ...(isStandby ? repairColumns : []),
    {
      key: 'who',
      header: t('whoHasIt'),
      render: ({ department, employee }) => [employee, department].filter(Boolean).join(', '),
    },
    {
      key: 'given',
      header: t('given'),
      render: ({ givenAt, returnBy }) => (
        <span className="whitespace-nowrap">
          {formatDate(givenAt)}
          {returnBy && (
            <span className="block text-sm text-ink-muted">
              {t('until', { date: formatDate(returnBy) })}
            </span>
          )}
        </span>
      ),
    },
    { key: 'status', header: ta('status'), render: (row) => <LoanStatusBadge loan={row} /> },
    { key: 'actions', header: '', render: (row) => <TakeBackButton loan={row} /> },
  ];

  return (
    <>
      <PageHeader
        title={isStandby ? t('title') : tr('tabs.loans')}
        description={isStandby ? t('hint') : tr('loansHint')}
      />
      {isStandby ? <TransferTabs /> : <RequisitionTabs />}
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            resetPage();
          }}
          options={([...LOAN_STATUSES, ''] as const).map((value) => ({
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
    </>
  );
}
