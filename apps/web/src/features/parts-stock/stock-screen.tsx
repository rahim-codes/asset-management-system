'use client';

import { STOCK_LEVELS, type StockLevel, type StockList, type StockRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { useCan } from '@/features/auth/use-session';
import { ExportButton } from '@/features/reports/export-button';
import { MasterForm } from '@/features/setup/master-form';
import { useLocalName } from '@/features/setup/use-master';
import { formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { RecordStock } from './record-stock';
import { RunningLow } from './running-low';
import { STOCK_PATH, useRefreshStock } from './stock-api';
import { MovesToday, PartMovesDialog } from './stock-moves';

const TONES = { OK: 'good', LOW: 'warn', FINISHED: 'warn' } as const;

type OpenDialog = { type: 'form'; part: StockRow | null } | { type: 'history'; part: StockRow };

export function StockScreen() {
  const t = useTranslations('stock');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const refresh = useRefreshStock();
  const [level, setLevel] = useState<StockLevel | ''>('');
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    StockRow,
    StockList
  >(STOCK_PATH, { level });
  const all = data && data.counts.OK + data.counts.LOW + data.counts.FINISHED;
  const withCount = (label: string, count: number | undefined) =>
    count === undefined ? label : `${label} ${count}`;

  const columns: Column<StockRow>[] = [
    {
      key: 'part',
      header: t('part'),
      render: (row) => (
        <span className="flex flex-col items-start">
          <Button
            variant="link"
            size="inline"
            className="text-left"
            onClick={() => setOpen({ type: 'history', part: row })}
          >
            {localName(row)}
          </Button>
          <span className="text-sm text-ink-muted">{row.partNo}</span>
        </span>
      ),
    },
    {
      key: 'quantity',
      header: t('inStore'),
      align: 'right',
      render: (row) => (
        <span className="whitespace-nowrap">
          <b>{row.quantity}</b> {row.unit}
        </span>
      ),
    },
    { key: 'minimum', header: t('minimum'), align: 'right', render: (row) => row.minimumStock },
    { key: 'used', header: t('used30Days'), align: 'right', render: (row) => row.usedLast30Days },
    {
      key: 'price',
      header: t('lastPrice'),
      align: 'right',
      render: (row) => row.lastPrice && formatMoney(row.lastPrice),
    },
    {
      key: 'status',
      header: t('status'),
      render: (row) => <Badge tone={TONES[row.level]}>{t(`levels.${row.level}`)}</Badge>,
    },
  ];
  if (can('parts_stock.edit')) {
    columns.push({
      key: 'edit',
      header: '',
      align: 'right',
      render: (row) => (
        <Button
          variant="link"
          size="inline"
          aria-label={`${tc('edit')}: ${localName(row)}`}
          onClick={() => setOpen({ type: 'form', part: row })}
        >
          {tc('edit')}
        </Button>
      ),
    });
  }

  return (
    <>
      <PageHeader
        title={t('title')}
        description={
          all === undefined
            ? undefined
            : t('summary', { count: all, value: formatMoney(data!.value) })
        }
        actions={
          <>
            <ExportButton reports={['stock-list']} />
            {can('parts_stock.add') && (
              <Button onClick={() => setOpen({ type: 'form', part: null })}>{t('addPart')}</Button>
            )}
          </>
        }
      />
      {data && <RunningLow parts={data.runningLow} />}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
            <FilterTabs
              label={t('status')}
              value={level}
              onChange={(value) => {
                setLevel(value);
                resetPage();
              }}
              options={[
                { value: '', label: withCount(tc('all'), all) },
                ...STOCK_LEVELS.filter((value) => value !== 'OK').map((value) => ({
                  value,
                  label: withCount(t(`levels.${value}`), data?.counts[value]),
                })),
              ]}
            />
            <div className="w-full sm:w-64">
              <TextField
                type="search"
                label={tc('search')}
                placeholder={t('searchHint')}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          {error ? (
            <Alert>{errorMessage(error)}</Alert>
          ) : (
            <DataTable columns={columns} rows={rows} />
          )}
          <Pagination {...pagination} />
        </div>
        <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-1">
          {can('parts_stock.add') && <RecordStock />}
          <MovesToday />
        </div>
      </div>
      {open?.type === 'history' && (
        <PartMovesDialog part={open.part} onClose={() => setOpen(null)} />
      )}
      {open?.type === 'form' && (
        <MasterForm
          resource="parts"
          row={open.part && { ...open.part }}
          path={`${STOCK_PATH}/parts`}
          title={t(open.part ? 'editPart' : 'addPart')}
          onSaved={refresh}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
