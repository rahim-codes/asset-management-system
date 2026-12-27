'use client';

import type { PhysicalAuditRow, PhysicalAuditStatus } from '@ams/shared';
import { PHYSICAL_AUDIT_STATUSES } from '@ams/shared';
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
import { auditPage, AUDITS_PATH } from './audit-api';
import { AuditDialog } from './audit-dialog';
import { AuditStatusBadge, useAreaText } from './audit-parts';

export function AuditsScreen() {
  const t = useTranslations('physicalAudit');
  const tc = useTranslations('common');
  const ta = useTranslations('assets');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const areaText = useAreaText();
  const [status, setStatus] = useState<PhysicalAuditStatus | ''>('');
  const [isAdding, setIsAdding] = useState(false);
  const { rows, error, search, setSearch, resetPage, pagination } = useListQuery<PhysicalAuditRow>(
    AUDITS_PATH,
    { status },
  );

  const columns: Column<PhysicalAuditRow>[] = [
    {
      key: 'audit',
      header: t('audit'),
      render: (row) => (
        <span className="block min-w-44">
          <Link href={auditPage(row.auditNo)} className="font-bold underline">
            {row.title}
          </Link>
          <span className="block text-sm text-ink-muted">
            {row.auditNo}, {formatDate(row.createdAt)}
          </span>
        </span>
      ),
    },
    { key: 'area', header: t('area'), render: areaText },
    {
      key: 'status',
      header: ta('status'),
      render: (row) => <AuditStatusBadge status={row.status} />,
    },
    ...(['WAITING', 'FOUND', 'WRONG_PLACE', 'MISSING'] as const).map(
      (result): Column<PhysicalAuditRow> => ({
        key: result,
        header: t(`results.${result}`),
        align: 'right',
        render: ({ counts }) => counts[result],
      }),
    ),
  ];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('hint')}
        actions={
          can('physical_audit.add') && <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>
        }
      />
      <div className="mb-4 flex flex-col gap-4">
        <FilterTabs
          label={ta('status')}
          value={status}
          onChange={(value) => {
            setStatus(value);
            resetPage();
          }}
          options={[
            { value: '', label: tc('all') },
            ...PHYSICAL_AUDIT_STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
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
      {isAdding && <AuditDialog onClose={() => setIsAdding(false)} />}
    </>
  );
}
