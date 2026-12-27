'use client';

import { SCRAP_STATUSES, type ScrapList, type ScrapRow, type ScrapStatus } from '@ams/shared';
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
import { formatDate, formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { AssetCell } from './asset-cell';
import { SCRAPS_PATH } from './control-api';
import { DecisionButtons, StepButton } from './decision-buttons';
import { SaleDialog, ScrapDialog } from './scrap-dialogs';

const TONES: Record<ScrapStatus, 'good' | 'neutral' | 'warn'> = {
  PENDING: 'warn',
  APPROVED: 'good',
  REJECTED: 'neutral',
  CANCELLED: 'neutral',
};

export function ScrapsScreen() {
  const t = useTranslations('scrap');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const [status, setStatus] = useState<ScrapStatus | ''>('');
  const [isAdding, setIsAdding] = useState(false);
  const [selling, setSelling] = useState<ScrapRow | null>(null);
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    ScrapRow,
    ScrapList
  >(SCRAPS_PATH, { status });

  const columns: Column<ScrapRow>[] = [
    {
      key: 'no',
      header: t('number'),
      render: ({ scrapNo, createdAt }) => (
        <span className="whitespace-nowrap">
          <b>{scrapNo}</b>
          <span className="block text-sm text-ink-muted">{formatDate(createdAt)}</span>
        </span>
      ),
    },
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
      key: 'reason',
      header: t('reason'),
      render: ({ reason, note, requestedBy }) => (
        <div className="min-w-44">
          {t(`reasons.${reason}`)}
          {note && <span className="block text-sm break-words text-ink-muted">{note}</span>}
          <span className="block text-sm text-ink-muted">
            {t('askedBy', { name: requestedBy })}
          </span>
        </div>
      ),
    },
    {
      key: 'price',
      header: ta('price'),
      align: 'right',
      render: ({ purchasePrice }) => purchasePrice && formatMoney(purchasePrice),
    },
    {
      key: 'repairs',
      header: t('repairCost'),
      align: 'right',
      render: ({ repairCost }) => repairCost && formatMoney(repairCost),
    },
    {
      key: 'status',
      header: ta('status'),
      render: (row) => (
        <>
          <Badge tone={TONES[row.status]}>{t(`statuses.${row.status}`)}</Badge>
          {row.decidedBy && row.decidedAt && (
            <span className="mt-1 block text-sm text-ink-muted">
              {row.decidedBy}, {formatDate(row.decidedAt)}
            </span>
          )}
          {row.decisionNote && (
            <span className="block text-sm break-words text-ink-muted">{row.decisionNote}</span>
          )}
        </>
      ),
    },
    {
      key: 'sale',
      header: t('salePrice'),
      align: 'right',
      render: ({ salePrice, soldOn, buyer }) =>
        salePrice && (
          <>
            {formatMoney(salePrice)}
            <span className="block text-sm text-ink-muted">
              {[buyer, soldOn && formatDate(soldOn)].filter(Boolean).join(', ')}
            </span>
          </>
        ),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <div className="flex flex-wrap gap-2.5">
          {row.actions.includes('DECIDE') && (
            <DecisionButtons path={`${SCRAPS_PATH}/${row.id}`} label={row.scrapNo} />
          )}
          {row.actions.includes('CANCEL') && (
            <StepButton
              path={`${SCRAPS_PATH}/${row.id}/cancel`}
              text={t('cancelRequest')}
              label={row.scrapNo}
              variant="outline"
            />
          )}
          {row.actions.includes('SELL') && (
            <Button variant="outline" onClick={() => setSelling(row)}>
              {t(row.salePrice ? 'changeSale' : 'addSale')}
              <span className="sr-only"> {row.scrapNo}</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={
          data && t('summary', { count: data.counts.APPROVED, amount: formatMoney(data.soldFor) })
        }
        actions={can('scrap.add') && <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>}
      />
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            resetPage();
          }}
          options={(['', ...SCRAP_STATUSES] as const).map((value) => ({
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
      {isAdding && <ScrapDialog onClose={() => setIsAdding(false)} />}
      {selling && <SaleDialog scrap={selling} onClose={() => setSelling(null)} />}
    </>
  );
}
