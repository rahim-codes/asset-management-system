'use client';

import type { ServiceReportRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { AssetCode } from '@/components/brand/asset-code';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { TextField } from '@/components/ui/text-field';
import { ExportButton } from '@/features/reports/export-button';
import { useLocalName } from '@/features/setup/use-master';
import { reportPage, REPORTS_PATH } from '@/features/tickets/ticket-api';
import { TicketStatusBadge } from '@/features/tickets/ticket-badges';
import { TicketFilters } from '@/features/tickets/ticket-filters';
import { formatDate, formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';

const NO_FILTERS = { departmentId: '', technicianId: '', from: '', to: '' };

export function ServiceReportsScreen() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const [filters, setFilters] = useState(NO_FILTERS);
  const { rows, error, search, setSearch, resetPage, pagination } = useListQuery<ServiceReportRow>(
    REPORTS_PATH,
    filters,
  );
  const change = (part: Partial<typeof NO_FILTERS>) => {
    setFilters((current) => ({ ...current, ...part }));
    resetPage();
  };

  const columns: Column<ServiceReportRow>[] = [
    {
      key: 'report',
      header: t('serviceReports.report'),
      render: (row) => (
        <span className="flex flex-col whitespace-nowrap">
          <Link href={reportPage(row.reportNo)} className="font-semibold text-brand-ink underline">
            {row.reportNo}
          </Link>
          <span className="text-sm text-ink-muted">{row.ticketNo}</span>
        </span>
      ),
    },
    {
      key: 'date',
      header: t('serviceReports.started'),
      render: (row) => <span className="whitespace-nowrap">{formatDate(row.startedAt)}</span>,
    },
    {
      key: 'asset',
      header: t('assets.asset'),
      render: (row) => (
        <span className="flex flex-col items-start gap-1">
          <span className="font-semibold">{row.asset.name}</span>
          <AssetCode code={row.asset.assetCode} />
        </span>
      ),
    },
    { key: 'problem', header: t('tickets.problem'), render: (row) => localName(row.problem) },
    { key: 'department', header: t('common.department'), render: (row) => row.department.name },
    { key: 'technician', header: t('tickets.technician'), render: (row) => row.technician.name },
    {
      key: 'status',
      header: t('serviceReports.status'),
      render: (row) => <TicketStatusBadge status={row.status} />,
    },
    {
      key: 'cost',
      header: t('serviceReports.cost'),
      align: 'right',
      render: (row) => formatMoney(row.totalCost),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('serviceReports.title')}
        description={t('serviceReports.hint')}
        actions={
          <ExportButton
            reports={['service-report-list']}
            filter={{ departmentId: filters.departmentId, from: filters.from, to: filters.to }}
          />
        }
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <TextField
          type="search"
          label={t('common.search')}
          placeholder={t('serviceReports.searchHint')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <TicketFilters
          value={{ departmentId: filters.departmentId, technicianId: filters.technicianId }}
          onChange={change}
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
