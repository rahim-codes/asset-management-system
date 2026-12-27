'use client';

import type { ScheduleList, ScheduleRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { AssetCell } from '@/features/asset-control/asset-cell';
import { useCan } from '@/features/auth/use-session';
import { ticketPage } from '@/features/tickets/ticket-api';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { SCHEDULES_PATH } from './maintenance-api';
import { MaintenanceTabs } from './maintenance-tabs';
import { ScheduleDialog } from './schedule-dialog';

export function SchedulesScreen() {
  const t = useTranslations('maintenance');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const [isActive, setIsActive] = useState<'true' | 'false'>('true');
  const [editing, setEditing] = useState<ScheduleRow | 'new' | null>(null);
  const { rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    ScheduleRow,
    ScheduleList
  >(SCHEDULES_PATH, { isActive });

  const columns: Column<ScheduleRow>[] = [
    {
      key: 'asset',
      header: ta('asset'),
      render: ({ asset, department }) => (
        <>
          <AssetCell {...asset} />
          <span className="text-sm text-ink-muted">{department}</span>
        </>
      ),
    },
    {
      key: 'title',
      header: t('what'),
      render: ({ title, technician }) => (
        <span className="block min-w-40">
          <b>{title}</b>
          <span className="block text-sm text-ink-muted">
            {technician?.name ?? t('noTechnician')}
          </span>
        </span>
      ),
    },
    {
      key: 'every',
      header: t('repeats'),
      render: ({ every, unit }) => t(`everyText.${unit}`, { count: every }),
    },
    {
      key: 'next',
      header: t('nextOn'),
      render: (row) =>
        row.isActive ? (
          <b className="whitespace-nowrap">{formatDate(row.nextOn)}</b>
        ) : (
          <Badge>{tc('inactive')}</Badge>
        ),
    },
    {
      key: 'last',
      header: t('lastTicket'),
      render: ({ lastTicket }) =>
        lastTicket && (
          <span className="flex flex-col items-start gap-1">
            {can('tickets.view') ? (
              <Link href={ticketPage(lastTicket.ticketNo)} className="whitespace-nowrap underline">
                {lastTicket.ticketNo}
              </Link>
            ) : (
              lastTicket.ticketNo
            )}
            <Badge tone={lastTicket.isDone ? 'good' : 'warn'}>
              {lastTicket.isDone ? t('done') : t('open')}
            </Badge>
          </span>
        ),
    },
    {
      key: 'edit',
      header: '',
      align: 'right',
      render: (row) =>
        can('maintenance.edit') && (
          <Button variant="link" size="inline" onClick={() => setEditing(row)}>
            {tc('edit')}
            <span className="sr-only"> {row.title}</span>
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={
          can('maintenance.add') && <Button onClick={() => setEditing('new')}>{t('new')}</Button>
        }
      />
      <MaintenanceTabs />
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={isActive}
          onChange={(value) => {
            setIsActive(value);
            resetPage();
          }}
          options={[
            { value: 'true', label: tc('active') },
            { value: 'false', label: tc('inactive') },
          ]}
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
      {editing && (
        <ScheduleDialog
          schedule={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
