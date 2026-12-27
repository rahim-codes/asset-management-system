'use client';

import {
  ASSET_STATUSES,
  AUDIT_ENTITIES,
  MASTER_RESOURCES,
  type AssetStatus,
  type AuditChange,
  type AuditRow,
} from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { SetupTabs } from '@/features/setup/setup-tabs';
import { formatDate, formatDateTime } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { FIELD_LABELS } from './field-labels';

const SHOWN_CHANGES = 4;
const NO_FILTERS = { entity: '', from: '', to: '' };

export function AuditScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [filters, setFilters] = useState(NO_FILTERS);
  const { rows, error, resetPage, pagination } = useListQuery<AuditRow>('/audit-logs', filters);
  const change = (part: Partial<typeof NO_FILTERS>) => {
    setFilters((current) => ({ ...current, ...part }));
    resetPage();
  };

  const entityName = (entity: string) => {
    const resource = MASTER_RESOURCES.find((name) => name === entity);
    if (resource) return t(`setup.sections.${resource}`);
    const key = `audit.entities.${entity}` as 'audit.entities.asset';
    return t.has(key) ? t(key) : entity;
  };
  const actionName = (action: string) => {
    const key = `audit.actions.${action}` as 'audit.actions.CREATE';
    return t.has(key) ? t(key) : action;
  };

  const columns: Column<AuditRow>[] = [
    {
      key: 'time',
      header: t('audit.time'),
      render: (row) => <span className="whitespace-nowrap">{formatDateTime(row.createdAt)}</span>,
    },
    { key: 'user', header: t('audit.user'), render: (row) => row.user ?? t('audit.system') },
    { key: 'action', header: t('audit.action'), render: (row) => actionName(row.action) },
    {
      key: 'record',
      header: t('audit.record'),
      render: (row) => (
        <>
          <span className="block min-w-44 font-semibold">{row.label}</span>
          <span className="block text-sm text-ink-muted">{entityName(row.entity)}</span>
        </>
      ),
    },
    {
      key: 'changes',
      header: t('audit.changes'),
      render: (row) => <Changes changes={row.changes} />,
    },
  ];

  return (
    <>
      <PageHeader title={t('setup.title')} description={t('audit.hint')} />
      <SetupTabs />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <SelectField
          label={t('audit.kind')}
          placeholder={t('common.all')}
          value={filters.entity}
          options={AUDIT_ENTITIES.map((entity) => ({ value: entity, label: entityName(entity) }))}
          onChange={(event) => change({ entity: event.target.value })}
        />
        <TextField
          type="date"
          label={t('audit.from')}
          value={filters.from}
          onChange={(event) => change({ from: event.target.value })}
        />
        <TextField
          type="date"
          label={t('audit.to')}
          value={filters.to}
          onChange={(event) => change({ to: event.target.value })}
        />
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
    </>
  );
}

function Changes({ changes }: { changes: AuditChange[] }) {
  const t = useTranslations();
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? changes : changes.slice(0, SHOWN_CHANGES);

  const fieldName = (field: string) => {
    const label = FIELD_LABELS[field];
    return label ? t(label) : field;
  };
  const show = (value: string | null) => {
    if (value === null) return t('audit.empty');
    if (value === 'true') return t('common.yes');
    if (value === 'false') return t('common.no');
    if (ASSET_STATUSES.some((status) => status === value)) {
      return t(`assetStatus.${value as AssetStatus}`);
    }
    return /^\d{4}-\d{2}-\d{2}T/.test(value) ? formatDate(value) : value;
  };

  return (
    <ul className="flex min-w-64 flex-col gap-0.5 text-sm">
      {shown.map(({ field, before, after }) => (
        <li key={field} className="break-words">
          <span className="text-ink-muted">{fieldName(field)}: </span>
          {before !== null && <del className="text-danger-ink">{show(before)}</del>}{' '}
          <ins className="font-semibold no-underline">{show(after)}</ins>
        </li>
      ))}
      {changes.length > shown.length && (
        <li>
          <Button variant="link" size="inline" onClick={() => setShowsAll(true)}>
            {t('audit.more', { count: changes.length - shown.length })}
          </Button>
        </li>
      )}
    </ul>
  );
}
