'use client';

import {
  REQUISITION_STATUSES,
  type RequisitionList,
  type RequisitionRow,
  type RequisitionStatus,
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
import { requisitionPage, REQUISITIONS_PATH } from './requisition-api';
import { RequisitionDialog } from './requisition-dialog';
import { RequisitionActions, RequisitionStatusBadge, useItemsText } from './requisition-parts';
import { RequisitionTabs } from './requisition-tabs';

export function RequisitionsScreen() {
  const t = useTranslations('requisition');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const itemsText = useItemsText();
  const [status, setStatus] = useState<RequisitionStatus | ''>('');
  const [isAdding, setIsAdding] = useState(false);
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    RequisitionRow,
    RequisitionList
  >(REQUISITIONS_PATH, { status });

  const columns: Column<RequisitionRow>[] = [
    {
      key: 'no',
      header: t('number'),
      render: ({ requisitionNo, createdAt }) => (
        <span className="whitespace-nowrap">
          <Link href={requisitionPage(requisitionNo)} className="font-bold underline">
            {requisitionNo}
          </Link>
          <span className="block text-sm text-ink-muted">{formatDate(createdAt)}</span>
        </span>
      ),
    },
    {
      key: 'items',
      header: t('what'),
      render: (row) => (
        <span className="block min-w-44">
          <b>{itemsText(row)}</b>
          <span className="block text-sm break-words text-ink-muted">{row.reason}</span>
        </span>
      ),
    },
    {
      key: 'who',
      header: t('forWhom'),
      render: ({ employee, department }) => [employee, department].filter(Boolean).join(', '),
    },
    {
      key: 'kind',
      header: t('howLong'),
      render: ({ kind, returnBy }) => (
        <span className="whitespace-nowrap">
          {returnBy ? t('until', { date: formatDate(returnBy) }) : t(`kinds.${kind}`)}
        </span>
      ),
    },
    {
      key: 'status',
      header: ta('status'),
      render: ({ status: value }) => <RequisitionStatusBadge status={value} />,
    },
    { key: 'actions', header: '', render: (row) => <RequisitionActions row={row} /> },
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={
          can('requisition.add') && <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>
        }
      />
      <RequisitionTabs />
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            resetPage();
          }}
          options={(['', ...REQUISITION_STATUSES] as const).map((value) => ({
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
      {isAdding && <RequisitionDialog onClose={() => setIsAdding(false)} />}
    </>
  );
}
