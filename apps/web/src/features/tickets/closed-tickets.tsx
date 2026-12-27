import type { TicketRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { AssetCode } from '@/components/brand/asset-code';
import { Alert } from '@/components/ui/alert';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { TextField } from '@/components/ui/text-field';
import { useLocalName } from '@/features/setup/use-master';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { ticketPage, TICKETS_PATH } from './ticket-api';

export function ClosedTickets({ filters }: { filters: Record<string, string> }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const localName = useLocalName();
  const { rows, error, search, setSearch, pagination } = useListQuery<TicketRow>(
    `${TICKETS_PATH}/closed`,
    filters,
  );
  const columns: Column<TicketRow>[] = [
    {
      key: 'ticket',
      header: t('tickets.ticket'),
      render: (row) => (
        <Link
          href={ticketPage(row.ticketNo)}
          className="font-semibold whitespace-nowrap text-brand-ink underline"
        >
          {row.ticketNo}
        </Link>
      ),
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
    {
      key: 'technician',
      header: t('tickets.technician'),
      render: (row) => row.assignedTo?.name ?? '',
    },
    {
      key: 'closed',
      header: t('tickets.closedOn'),
      render: (row) => (
        <span className="whitespace-nowrap">{row.closedAt && formatDate(row.closedAt)}</span>
      ),
    },
  ];
  return (
    <>
      <div className="mb-4 max-w-md">
        <TextField
          type="search"
          label={t('common.search')}
          placeholder={t('tickets.searchHint')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={rows} />}
      <Pagination {...pagination} />
    </>
  );
}
