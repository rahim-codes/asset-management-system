'use client';

import {
  AUDIT_ITEM_FILTERS,
  type AuditItemFilter,
  type AuditItemRow,
  type PhysicalAuditRow,
} from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { AssetCell } from '@/features/asset-control/asset-cell';
import { useCan } from '@/features/auth/use-session';
import { formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { auditPath, AUDITS_PATH, useAuditStep, usePhysicalAudit } from './audit-api';
import { AuditResultBadge, AuditStatusBadge, useAreaText } from './audit-parts';
import { ScanPanel } from './scan-panel';

export function AuditScreen({ auditNo }: { auditNo: string }) {
  const t = useTranslations('physicalAudit');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const areaText = useAreaText();
  const { data: audit, error } = usePhysicalAudit(auditNo);
  const [ending, setEnding] = useState<'close' | 'cancel' | null>(null);
  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (!audit) return <p role="status">{tc('loading')}</p>;
  const isOpen = audit.status === 'OPEN';
  return (
    <>
      <Link href="/audit" className={buttonStyles({ variant: 'link', size: 'inline' })}>
        {t('backToList')}
      </Link>
      <PageHeader
        title={audit.title}
        description={`${audit.auditNo}, ${areaText(audit)}`}
        actions={
          isOpen && (
            <>
              {can('physical_audit.add') && (
                <Button variant="outline" onClick={() => setEnding('cancel')}>
                  {t('cancelAudit')}
                </Button>
              )}
              {can('physical_audit.edit') && (
                <Button onClick={() => setEnding('close')}>{t('close')}</Button>
              )}
            </>
          )
        }
      />
      <div className="flex flex-col gap-5">
        <p className="flex flex-wrap items-center gap-2.5 text-[15px] text-ink-muted">
          <AuditStatusBadge status={audit.status} />
          {t('begunBy', { name: audit.createdBy, time: formatDateTime(audit.createdAt) })}
          {audit.closedBy &&
            audit.closedAt &&
            ` ${t('endedBy', { name: audit.closedBy, time: formatDateTime(audit.closedAt) })}`}
        </p>
        {isOpen && can('physical_audit.edit') && <ScanPanel audit={audit} />}
        <AuditItems audit={audit} />
      </div>
      {ending && <EndDialog audit={audit} step={ending} onClose={() => setEnding(null)} />}
    </>
  );
}

function AuditItems({ audit }: { audit: PhysicalAuditRow }) {
  const t = useTranslations('physicalAudit');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const errorMessage = useErrorMessage();
  const [result, setResult] = useState<AuditItemFilter | ''>('');
  const { rows, error, search, setSearch, resetPage, pagination } = useListQuery<AuditItemRow>(
    `${auditPath(audit.auditNo)}/items`,
    { result },
  );
  const all = Object.values(audit.counts).reduce((sum, count) => sum + count, 0);
  const columns: Column<AuditItemRow>[] = [
    { key: 'asset', header: ta('asset'), render: ({ asset }) => <AssetCell {...asset} /> },
    {
      key: 'result',
      header: t('result'),
      render: ({ result: value, isExpected, gatePassNo }) => (
        <span className="flex flex-col items-start gap-1">
          <AuditResultBadge result={value ?? 'WAITING'} />
          {!isExpected && <span className="text-sm text-ink-muted">{t('notOnList')}</span>}
          {gatePassNo && (
            <span className="text-sm text-ink-muted">{t('outside', { gatePassNo })}</span>
          )}
        </span>
      ),
    },
    {
      key: 'place',
      header: t('shouldBeAt'),
      render: ({ place, user }) => (
        <span className="block min-w-32">
          {place}
          {user && <span className="block text-sm text-ink-muted">{user}</span>}
        </span>
      ),
    },
    { key: 'foundAt', header: t('foundAt'), render: ({ foundAt }) => foundAt },
    {
      key: 'scanned',
      header: t('scanned'),
      render: ({ scannedBy, scannedAt }) =>
        scannedAt && (
          <span className="block min-w-32">
            {formatDateTime(scannedAt)}
            <span className="block text-sm text-ink-muted">{scannedBy}</span>
          </span>
        ),
    },
  ];
  return (
    <section aria-label={t('items')} className="flex flex-col gap-4">
      <FilterTabs
        label={t('result')}
        value={result}
        onChange={(value) => {
          setResult(value);
          resetPage();
        }}
        options={[
          { value: '', label: `${tc('all')} (${all})` },
          ...AUDIT_ITEM_FILTERS.map((value) => ({
            value,
            label: `${t(`results.${value}`)} (${audit.counts[value]})`,
          })),
        ]}
      />
      <div className="max-w-md">
        <TextField
          type="search"
          label={tc('search')}
          placeholder={t('itemSearchHint')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
    </section>
  );
}

function EndDialog({
  audit,
  step,
  onClose,
}: {
  audit: PhysicalAuditRow;
  step: 'close' | 'cancel';
  onClose: () => void;
}) {
  const t = useTranslations('physicalAudit');
  const errorMessage = useErrorMessage();
  const end = useAuditStep<void>(`${AUDITS_PATH}/${audit.id}/${step}`, onClose);
  const label = t(step === 'close' ? 'close' : 'cancelAudit');
  return (
    <Dialog title={label} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          end.mutate();
        }}
      >
        {end.isError && <Alert>{errorMessage(end.error)}</Alert>}
        <p>
          {step === 'close'
            ? t('closeQuestion', { count: audit.counts.WAITING })
            : t('cancelQuestion')}
        </p>
        <FormActions isSaving={end.isPending} onCancel={onClose} saveLabel={label} />
      </form>
    </Dialog>
  );
}
