'use client';

import { LICENSE_STATES, type LicenseList, type LicenseRow, type LicenseState } from '@ams/shared';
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
import { formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { licensePage, LICENSES_PATH } from './license-api';
import { LicenseDialog } from './license-dialog';
import { LicenseBadge, useEndText } from './license-parts';

export function LicensesScreen() {
  const t = useTranslations('licenses');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const endText = useEndText();
  const [state, setState] = useState<LicenseState | ''>('');
  const [isAdding, setIsAdding] = useState(false);
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    LicenseRow,
    LicenseList
  >(LICENSES_PATH, { state });

  const columns: Column<LicenseRow>[] = [
    {
      key: 'name',
      header: t('name'),
      render: ({ id, name, supplier }) => (
        <span className="block min-w-44">
          <Link href={licensePage(id)} className="font-bold underline">
            {name}
          </Link>
          <span className="block text-sm text-ink-muted">{supplier?.name}</span>
        </span>
      ),
    },
    {
      key: 'used',
      header: t('inUse'),
      align: 'right',
      render: ({ used, seats }) => (
        <span className="whitespace-nowrap">{t('usedOf', { used, seats })}</span>
      ),
    },
    {
      key: 'end',
      header: t('endsOn'),
      render: (row) => <span className="whitespace-nowrap">{endText(row)}</span>,
    },
    { key: 'state', header: ta('status'), render: (row) => <LicenseBadge license={row} /> },
    {
      key: 'cost',
      header: t('cost'),
      align: 'right',
      render: ({ cost }) => cost && formatMoney(cost),
    },
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={
          can('licenses.add') && <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>
        }
      />
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={state}
          onChange={(value) => {
            setState(value);
            resetPage();
          }}
          options={(['', ...LICENSE_STATES] as const).map((value) => ({
            value,
            label: value
              ? `${t(`states.${value}`)} ${data?.counts[value] ?? ''}`.trim()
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
      {isAdding && <LicenseDialog license={null} onClose={() => setIsAdding(false)} />}
    </>
  );
}
