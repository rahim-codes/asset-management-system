'use client';

import type { Clearance } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Paper, PaperFact, PaperSignatures } from '@/components/print/paper';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { assetPage } from '@/features/assets/asset-api';
import { useCan, useSession } from '@/features/auth/use-session';
import { useMasterOptions } from '@/features/setup/use-master';
import { api } from '@/lib/api-client';
import { formatDate, today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { usePrintName } from '@/lib/use-print-name';
import { CLEARANCE_PATH, clearancePage, useControlStep } from './control-api';
import { TakeBackButton } from './standby-parts';
import { TransferTabs } from './transfer-tabs';

/** FR-26: before somebody leaves, everything on this list must be back. */
export function ClearanceScreen() {
  const t = useTranslations('clearance');
  const tc = useTranslations('common');
  const can = useCan();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const employeeId = useSearchParams().get('employee') ?? '';
  const employees = useMasterOptions('employees').data ?? [];
  const { data, error } = useQuery({
    queryKey: [CLEARANCE_PATH, employeeId],
    queryFn: () => api<Clearance>(`${CLEARANCE_PATH}/${employeeId}`),
    enabled: employeeId !== '',
  });
  usePrintName(data ? `${t('paperTitle')} ${data.employee.name}` : t('title'));

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('title')}
          description={t('hint')}
          actions={
            data &&
            can('transfer.print') && <Button onClick={() => window.print()}>{t('print')}</Button>
          }
        />
        <TransferTabs />
        <div className="mb-5 max-w-md">
          <SelectField
            label={t('employee')}
            placeholder={tc('choose')}
            options={employees.map(({ id, name, employeeNo }) => ({
              value: id,
              label: `${name} (${employeeNo})`,
            }))}
            value={employeeId}
            onChange={(event) => router.replace(clearancePage(event.target.value))}
          />
        </div>
      </div>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {employeeId && !data && !error && <p role="status">{tc('loading')}</p>}
      {data && user && (
        <div className="grid items-start gap-5 lg:grid-cols-2 print:block">
          <div className="flex flex-col gap-5 print:hidden">
            {/* A new form for another employee, so no tick stays from the last one. */}
            <Holding key={data.employee.id} clearance={data} />
            <Lent clearance={data} />
          </div>
          <ClearancePaper clearance={data} companyName={user.company.name} />
        </div>
      )}
    </>
  );
}

function Holding({ clearance: { employee, holding } }: { clearance: Clearance }) {
  const t = useTranslations('clearance');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const [chosen, setChosen] = useState<Record<string, { isDamaged: boolean } | undefined>>({});
  const [note, setNote] = useState('');
  const mayTake = can('transfer.add');
  const send = useControlStep(`${CLEARANCE_PATH}/${employee.id}/take-back`, {
    onDone: () => {
      setChosen({});
      setNote('');
    },
  });
  // Something can leave the list while it is ticked.
  const items = holding.flatMap(({ id }) => {
    const choice = chosen[id];
    return choice ? [{ assetId: id, ...choice }] : [];
  });
  return (
    <form
      className="flex flex-col gap-4 rounded-lg bg-surface p-6"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate({ items, note });
      }}
    >
      <h2 className="text-lg font-bold">{t('holding', { count: holding.length })}</h2>
      {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
      {holding.length === 0 && <p className="text-[15px] text-ink-muted">{t('nothingLeft')}</p>}
      <ul>
        {holding.map(({ id, name, assetCode, status }) => (
          <li
            key={id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-2.5 last:border-0"
          >
            {mayTake ? (
              <Checkbox
                label={`${name}, ${assetCode}`}
                checked={Boolean(chosen[id])}
                onChange={(event) =>
                  setChosen((all) => ({
                    ...all,
                    [id]: event.target.checked ? { isDamaged: false } : undefined,
                  }))
                }
              />
            ) : (
              <a href={assetPage(assetCode)} className="text-[15px] underline">
                {name}, {assetCode}
              </a>
            )}
            {status === 'UNDER_REPAIR' && <Badge tone="warn">{t('inRepair')}</Badge>}
            {chosen[id] && (
              <Checkbox
                label={t('isDamaged')}
                checked={chosen[id].isDamaged}
                onChange={(event) =>
                  setChosen((all) => ({ ...all, [id]: { isDamaged: event.target.checked } }))
                }
              />
            )}
          </li>
        ))}
      </ul>
      {mayTake && holding.length > 0 && (
        <>
          <TextField
            label={t('note')}
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button
            type="submit"
            className="self-start"
            disabled={items.length === 0}
            isLoading={send.isPending}
          >
            {t('takeBack', { count: items.length })}
          </Button>
        </>
      )}
    </form>
  );
}

function Lent({ clearance: { lent } }: { clearance: Clearance }) {
  const t = useTranslations('clearance');
  if (lent.length === 0) return null;
  return (
    <section className="rounded-lg bg-surface p-6">
      <h2 className="mb-3 text-lg font-bold">{t('standby')}</h2>
      <ul>
        {lent.map((loan) => (
          <li
            key={loan.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2 text-[15px]"
          >
            {loan.asset.name}, {loan.asset.assetCode}
            <TakeBackButton loan={loan} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ClearancePaper({
  clearance: { employee, holding, lent, returned },
  companyName,
}: {
  clearance: Clearance;
  companyName: string;
}) {
  const t = useTranslations('clearance');
  const tc = useTranslations('common');
  const open = [...holding, ...lent.map(({ asset }) => asset)];
  return (
    <Paper
      companyName={companyName}
      title={t('paperTitle')}
      number={formatDate(today())}
      qr={{
        value: `${process.env.NEXT_PUBLIC_WEB_URL ?? window.location.origin}${clearancePage(employee.id)}`,
        label: employee.employeeNo,
      }}
    >
      <dl className="grid grid-cols-2 gap-x-5 gap-y-3">
        <PaperFact label={t('employee')}>{employee.name}</PaperFact>
        <PaperFact label={t('employeeNo')}>{employee.employeeNo}</PaperFact>
        <PaperFact label={tc('department')}>{employee.department}</PaperFact>
        {employee.designation && (
          <PaperFact label={t('designation')}>{employee.designation}</PaperFact>
        )}
      </dl>
      <p className={open.length > 0 ? 'font-bold text-danger-ink' : 'font-bold text-brand-ink'}>
        {open.length > 0 ? t('notCleared', { count: open.length }) : t('cleared')}
      </p>
      <PaperList title={t('stillHas')} rows={open} />
      <PaperList
        title={t('gaveBack')}
        rows={returned}
        extra={({ receivedAt, receivedBy }) =>
          [formatDate(receivedAt), receivedBy].filter(Boolean).join(', ')
        }
      />
      <PaperSignatures
        people={[
          { role: t('employee'), name: employee.name },
          { role: t('assetManager') },
          { role: t('departmentHead') },
        ]}
      />
    </Paper>
  );
}

function PaperList<Row extends { id: string; assetCode: string; name: string }>({
  title,
  rows,
  extra,
}: {
  title: string;
  rows: Row[];
  extra?: (row: Row) => string;
}) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1 font-bold">{title}</h3>
      <ul>
        {rows.map((row, index) => (
          <li
            key={`${row.id}-${index}`}
            className="flex justify-between gap-4 border-b border-line py-1.5"
          >
            <span>
              {row.name}, {row.assetCode}
            </span>
            {extra && <span className="text-right text-ink-muted">{extra(row)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
