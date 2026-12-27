'use client';

import type { MasterResource, MasterRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { TextField } from '@/components/ui/text-field';
import { formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { MasterForm } from './master-form';
import { SETUP_SCREENS } from './setup-config';
import { SetupTabs } from './setup-tabs';

const readPath = (row: MasterRow, path: string): unknown =>
  path
    .split('.')
    .reduce<unknown>((value, key) => (value as Record<string, unknown> | null)?.[key], row);

/** One screen for every Setup list. SETUP_SCREENS says what differs. */
export function MasterScreen({ resource }: { resource: MasterResource }) {
  const t = useTranslations('setup');
  const tCommon = useTranslations('common');
  const errorMessage = useErrorMessage();
  const { rows, error, search, setSearch, pagination } = useListQuery<MasterRow>(
    `/master/${resource}`,
  );
  // null: closed. 'new': an empty form.
  const [editing, setEditing] = useState<MasterRow | 'new' | null>(null);

  const showValue = (row: MasterRow, path: string) => {
    const value = readPath(row, path);
    if (path === 'category.name' && !value) return t('general');
    if (path === 'lastPrice') return value ? formatMoney(String(value)) : '';
    if (typeof value === 'boolean') return tCommon(value ? 'yes' : 'no');
    return String(value ?? '');
  };

  const columns: Column<MasterRow>[] = [
    ...SETUP_SCREENS[resource].columns.map(({ label, path, align }) => ({
      key: path,
      header: t(`fields.${label}`),
      align,
      render: (row: MasterRow) =>
        path === 'name' ? (
          <span className="font-semibold">{showValue(row, path)}</span>
        ) : (
          showValue(row, path)
        ),
    })),
    {
      key: 'status',
      header: t('status'),
      render: (row) => (
        <Badge tone={row.isActive ? 'good' : 'neutral'}>
          {tCommon(row.isActive ? 'active' : 'inactive')}
        </Badge>
      ),
    },
    {
      key: 'edit',
      header: '',
      align: 'right',
      render: (row) => (
        <Button variant="link" size="inline" onClick={() => setEditing(row)}>
          {tCommon('edit')}
          <span className="sr-only"> {row.name as string}</span>
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={<Button onClick={() => setEditing('new')}>{t('add')}</Button>}
      />
      <SetupTabs />
      <div className="mb-4 max-w-md">
        <TextField
          type="search"
          label={tCommon('search')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
      <p className="mt-4 text-sm text-ink-muted">{t('offHint')}</p>
      {editing && (
        <MasterForm
          resource={resource}
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
