'use client';

import type { GatePassRow, VendorJob, VendorOverview, VendorSummary } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { SelectField } from '@/components/ui/select-field';
import { useCan } from '@/features/auth/use-session';
import { gatePassPage, useBackTime, VENDOR_PATH } from '@/features/gate-pass/gate-pass-api';
import { GatePassDialog } from '@/features/gate-pass/gate-pass-dialog';
import { ReturnDialog } from '@/features/gate-pass/return-dialog';
import { MasterForm } from '@/features/setup/master-form';
import { useLocalName } from '@/features/setup/use-master';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDate, formatMoney, today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';

const YEARS_BACK = 3;

type OpenDialog = 'send' | 'vendor' | GatePassRow;

/** FR-22: what is at a vendor now, and which vendor does the best work. */
export function VendorRepairScreen() {
  const t = useTranslations('vendorRepair');
  const tc = useTranslations('common');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const thisYear = Number(today().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [vendorId, setVendorId] = useState('');
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const close = () => setOpen(null);
  const { data, error } = useQuery({
    queryKey: [VENDOR_PATH, year],
    queryFn: () => api<VendorOverview>(`${VENDOR_PATH}?year=${year}`),
  });
  const vendor = data?.vendors.find(({ id }) => id === vendorId) ?? data?.vendors[0];

  return (
    <>
      <PageHeader
        title={t('title')}
        description={
          data &&
          t('summary', { count: data.jobs, year: String(year), cost: formatMoney(data.totalCost) })
        }
        actions={
          can('gate_pass.add') && (
            <>
              <Button variant="outline" onClick={() => setOpen('vendor')}>
                {t('addVendor')}
              </Button>
              <Button onClick={() => setOpen('send')}>{t('send')}</Button>
            </>
          )
        }
      />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!data && !error && <p role="status">{tc('loading')}</p>}
      {data && (
        <div className="flex flex-col gap-8">
          <section>
            <h2 className="mb-3 text-lg font-bold">{t('atVendorNow')}</h2>
            {data.outside.length === 0 && <p className="text-ink-muted">{t('nothingOutside')}</p>}
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.outside.map((pass) => (
                <OutsideCard
                  key={pass.id}
                  pass={pass}
                  onReturn={can('gate_pass.edit') ? () => setOpen(pass) : undefined}
                />
              ))}
            </ul>
          </section>
          <section>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">{t('compare', { year: String(year) })}</h2>
                <p className="text-[15px] text-ink-muted">{t('cameBackHint')}</p>
              </div>
              <div className="w-32">
                <SelectField
                  label={t('year')}
                  options={Array.from({ length: YEARS_BACK }, (_, index) => ({
                    value: String(thisYear - index),
                    label: String(thisYear - index),
                  }))}
                  value={String(year)}
                  onChange={(event) => setYear(Number(event.target.value))}
                />
              </div>
            </div>
            <VendorTable vendors={data.vendors} chosenId={vendor?.id} onChoose={setVendorId} />
          </section>
          {vendor && <LastJobs vendor={vendor} />}
        </div>
      )}
      {open === 'send' && <GatePassDialog kind="repair" onClose={close} />}
      {open === 'vendor' && (
        <MasterForm
          resource="suppliers"
          row={null}
          path={`${VENDOR_PATH}/vendors`}
          title={t('addVendor')}
          // Whoever is added here repairs assets, or they would not be added here.
          without={['isVendor']}
          onClose={close}
        />
      )}
      {open !== null && typeof open === 'object' && <ReturnDialog pass={open} onClose={close} />}
    </>
  );
}

function OutsideCard({ pass, onReturn }: { pass: GatePassRow; onReturn?: () => void }) {
  const t = useTranslations('vendorRepair');
  const { text, isLate } = useBackTime()(pass);
  return (
    <li className="flex flex-col gap-1 rounded-lg bg-surface p-5 text-[15px]">
      <div className="flex justify-between gap-3">
        <Link href={gatePassPage(pass.gatePassNo)} className="font-bold break-words underline">
          {pass.asset.name}
        </Link>
        <span className={cn('font-semibold whitespace-nowrap', isLate && 'text-danger-ink')}>
          {text}
        </span>
      </div>
      <p>{pass.supplier}</p>
      <p className="text-ink-muted">
        {t('sentAndDue', { sent: formatDate(pass.outAt), due: formatDate(pass.returnBy) })}
      </p>
      <p className="text-ink-muted">
        {pass.quotedCost ? t('quoted', { cost: formatMoney(pass.quotedCost) }) : t('noQuote')}
      </p>
      {onReturn && (
        <Button variant="outline" className="mt-2 self-start" onClick={onReturn}>
          {t('cameBackButton')}
        </Button>
      )}
    </li>
  );
}

interface VendorTableProps {
  vendors: VendorSummary[];
  chosenId: string | undefined;
  onChoose: (id: string) => void;
}

function VendorTable({ vendors, chosenId, onChoose }: VendorTableProps) {
  const t = useTranslations('vendorRepair');
  const columns: Column<VendorSummary>[] = [
    {
      key: 'vendor',
      header: t('vendor'),
      render: ({ id, name }) => (
        <button
          type="button"
          aria-pressed={id === chosenId}
          onClick={() => onChoose(id)}
          className={cn(
            'text-left font-semibold text-brand-ink underline',
            id === chosenId && 'decoration-2',
          )}
        >
          {name}
        </button>
      ),
    },
    { key: 'jobs', header: t('jobs'), align: 'right', render: ({ jobs }) => jobs },
    {
      key: 'days',
      header: t('averageDays'),
      align: 'right',
      render: ({ averageDays }) => averageDays,
    },
    {
      key: 'total',
      header: t('totalCost'),
      align: 'right',
      render: ({ totalCost }) => formatMoney(totalCost),
    },
    {
      key: 'perJob',
      header: t('perJob'),
      align: 'right',
      render: ({ costPerJob }) => costPerJob && formatMoney(costPerJob),
    },
    {
      key: 'cameBack',
      header: t('cameBack'),
      align: 'right',
      render: ({ cameBack, returned }) =>
        returned > 0 && (
          <span className="whitespace-nowrap">
            {t('cameBackShare', {
              percent: Math.round((cameBack / returned) * 100),
              count: cameBack,
              total: returned,
            })}
          </span>
        ),
    },
  ];
  return <DataTable columns={columns} rows={vendors} />;
}

function LastJobs({ vendor }: { vendor: VendorSummary }) {
  const t = useTranslations('vendorRepair');
  const localName = useLocalName();
  const errorMessage = useErrorMessage();
  const { data: jobs, error } = useQuery({
    queryKey: [VENDOR_PATH, 'jobs', vendor.id],
    queryFn: () => api<VendorJob[]>(`${VENDOR_PATH}/vendors/${vendor.id}/jobs`),
  });
  const columns: Column<VendorJob>[] = [
    {
      key: 'asset',
      header: t('asset'),
      render: ({ asset, gatePassNo }) => (
        <span className="flex flex-col">
          <Link href={gatePassPage(gatePassNo)} className="font-semibold text-brand-ink underline">
            {asset.name}
          </Link>
          <span className="text-sm text-ink-muted">{asset.assetCode}</span>
        </span>
      ),
    },
    { key: 'problem', header: t('problem'), render: ({ problem }) => localName(problem) },
    {
      key: 'sent',
      header: t('sent'),
      render: ({ sentAt }) => <span className="whitespace-nowrap">{formatDate(sentAt)}</span>,
    },
    { key: 'days', header: t('days'), align: 'right', render: ({ days }) => days },
    {
      key: 'cost',
      header: t('cost'),
      align: 'right',
      render: ({ cost }) => cost && formatMoney(cost),
    },
    {
      key: 'result',
      header: t('result'),
      render: ({ returnedAt, cameBack }) => {
        if (!returnedAt) return <Badge>{t('stillThere')}</Badge>;
        return cameBack ? (
          <Badge tone="warn">{t('cameBack')}</Badge>
        ) : (
          <Badge tone="good">{t('fixed')}</Badge>
        );
      },
    },
  ];
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold">{t('lastJobs', { vendor: vendor.name })}</h2>
      {error ? <Alert>{errorMessage(error)}</Alert> : <DataTable columns={columns} rows={jobs} />}
    </section>
  );
}
