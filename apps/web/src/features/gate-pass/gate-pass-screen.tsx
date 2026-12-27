'use client';

import {
  GATE_PASS_STATUSES,
  type GatePassList,
  type GatePassRow,
  type GatePassStatus,
} from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { FilterTabs } from '@/components/ui/tabs';
import { TextField } from '@/components/ui/text-field';
import { useCan, useSession } from '@/features/auth/use-session';
import { cn } from '@/lib/cn';
import { useErrorMessage } from '@/lib/use-error-message';
import { useListQuery } from '@/lib/use-list-query';
import { usePrintName } from '@/lib/use-print-name';
import { GATE_PASS_PATH, gatePassPage, useBackTime, useGatePass } from './gate-pass-api';
import { GatePassDialog } from './gate-pass-dialog';
import { GatePassPaper } from './gate-pass-paper';
import { ReturnDialog } from './return-dialog';

/** The list, with the paper of the chosen one next to it. On a phone only one of them shows. */
export function GatePassScreen() {
  const t = useTranslations('gatePass');
  const tc = useTranslations('common');
  const can = useCan();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const chosenNo = useSearchParams().get('no') ?? undefined;
  const [status, setStatus] = useState<GatePassStatus | ''>('');
  const [isAdding, setIsAdding] = useState(false);
  const { data, rows, error, search, setSearch, resetPage, pagination } = useListQuery<
    GatePassRow,
    GatePassList
  >(GATE_PASS_PATH, { status });
  const counts = data?.counts;
  const countOf = (value: GatePassStatus | '') =>
    counts && (value ? counts[value] : counts.OUTSIDE + counts.RETURNED);
  const shownNo = chosenNo ?? rows?.[0]?.gatePassNo;

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('title')}
          description={counts && t('summary', { outside: counts.OUTSIDE, late: counts.LATE })}
          actions={
            <>
              <Link href="/vendor-repair" className={buttonStyles({ variant: 'outline' })}>
                {t('vendorRepair')}
              </Link>
              {can('gate_pass.add') && (
                <Button onClick={() => setIsAdding(true)}>{t('new')}</Button>
              )}
            </>
          }
        />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2 print:block">
        <div className={cn('min-w-0 print:hidden', chosenNo && 'hidden lg:block')}>
          <div className="mb-4 flex flex-col gap-4">
            <FilterTabs
              label={t('status')}
              value={status}
              onChange={(value) => {
                setStatus(value);
                resetPage();
              }}
              options={(['', ...GATE_PASS_STATUSES] as const).map((value) => ({
                value,
                label: [value ? t(`statuses.${value}`) : tc('all'), countOf(value)]
                  .filter((part) => part !== undefined)
                  .join(' '),
              }))}
            />
            <TextField
              type="search"
              label={tc('search')}
              placeholder={t('searchHint')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {error && <Alert>{errorMessage(error)}</Alert>}
          {!rows && !error && <p role="status">{tc('loading')}</p>}
          <ul className="flex flex-col gap-2.5">
            {rows?.map((pass) => (
              <PassCard key={pass.id} pass={pass} isChosen={pass.gatePassNo === shownNo} />
            ))}
          </ul>
          {rows?.length === 0 && <p className="text-ink-muted">{tc('nothingFound')}</p>}
          <Pagination {...pagination} />
          <p className="mt-4 text-[15px] text-ink-muted">{t('alertNote')}</p>
        </div>
        {shownNo && (
          <div className={cn('min-w-0', !chosenNo && 'hidden lg:block print:block')}>
            <PassDetail gatePassNo={shownNo} />
          </div>
        )}
      </div>
      {isAdding && (
        <GatePassDialog
          kind="other"
          onDone={(gatePassNo) => router.push(gatePassPage(gatePassNo))}
          onClose={() => setIsAdding(false)}
        />
      )}
    </>
  );
}

function PassCard({ pass, isChosen }: { pass: GatePassRow; isChosen: boolean }) {
  const t = useTranslations('gatePass');
  const { text, isLate } = useBackTime()(pass);
  return (
    <li>
      <Link
        href={gatePassPage(pass.gatePassNo)}
        scroll={false}
        aria-current={isChosen ? 'true' : undefined}
        className={cn(
          'flex items-center justify-between gap-4 rounded-lg border-2 bg-surface p-4 text-[15px]',
          isChosen ? 'border-brand' : 'border-transparent hover:border-line-strong',
        )}
      >
        <span className="min-w-0">
          <span className="block font-bold break-words">{pass.asset.name}</span>
          <span className="block text-ink-muted">
            {t('to', { number: pass.gatePassNo, supplier: pass.supplier })}
          </span>
        </span>
        <span
          className={cn(
            'text-right font-semibold',
            isLate && 'text-danger-ink',
            pass.returnedAt && 'font-normal text-ink-muted',
          )}
        >
          {text}
        </span>
      </Link>
    </li>
  );
}

function PassDetail({ gatePassNo }: { gatePassNo: string }) {
  const t = useTranslations('gatePass');
  const can = useCan();
  const errorMessage = useErrorMessage();
  const { data: user } = useSession();
  const { data: pass, error } = useGatePass(gatePassNo);
  const [isReturning, setIsReturning] = useState(false);
  usePrintName(gatePassNo);

  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (!pass || !user) return <p role="status">{t('loading')}</p>;
  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/gate-pass"
        className={cn(
          buttonStyles({ variant: 'link', size: 'inline' }),
          'self-start lg:hidden print:hidden',
        )}
      >
        {t('backToList')}
      </Link>
      <GatePassPaper pass={pass} companyName={user.company.name} />
      <div className="flex flex-wrap gap-2.5 print:hidden">
        {can('gate_pass.print') && <Button onClick={() => window.print()}>{t('print')}</Button>}
        {can('gate_pass.edit') && !pass.returnedAt && (
          <Button variant="outline" onClick={() => setIsReturning(true)}>
            {t('cameBack')}
          </Button>
        )}
      </div>
      {isReturning && <ReturnDialog pass={pass} onClose={() => setIsReturning(false)} />}
    </div>
  );
}
