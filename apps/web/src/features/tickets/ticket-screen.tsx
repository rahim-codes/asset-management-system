'use client';

import type { TicketDetail } from '@ams/shared';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { AssetCode } from '@/components/brand/asset-code';
import { Alert } from '@/components/ui/alert';
import { buttonStyles } from '@/components/ui/button';
import { StandbyPanel } from '@/features/asset-control/standby-parts';
import { assetPage } from '@/features/assets/asset-api';
import { useCan, useSession } from '@/features/auth/use-session';
import { useLocalName } from '@/features/setup/use-master';
import { cn } from '@/lib/cn';
import { formatDate, formatDateTime, formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { EarlierSolutions } from './earlier-solutions';
import { ReportForm } from './report-form';
import { reportPage, TICKETS_PATH, useTicket } from './ticket-api';
import { TicketActions } from './ticket-actions';
import { TicketStatusBadge, UrgentBadge } from './ticket-badges';
import { TicketPhotos } from './ticket-photos';
import { TicketTimeline } from './ticket-timeline';
import { useDuration, useTimeLeft } from './use-ticket-time';

export function TicketScreen({ ticketNo }: { ticketNo: string }) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const { data: ticket, error } = useTicket(ticketNo);
  return (
    <>
      <p className="mb-2">
        <Link href={TICKETS_PATH} className={buttonStyles({ variant: 'link', size: 'inline' })}>
          {t('back')}
        </Link>
      </p>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {!ticket && !error && <p role="status">{t('loading')}</p>}
      {ticket && <TicketPage ticket={ticket} />}
    </>
  );
}

function TicketPage({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const localName = useLocalName();
  const { data: user } = useSession();
  const photoFailed = useSearchParams().get('photo') === 'failed';
  const { text: time, isLate } = useTimeLeft()(ticket);
  const { report } = ticket;
  const mayEdit = ticket.actions.includes('EDIT_REPORT');
  const mayShowProblem = ticket.status !== 'CLOSED' && ticket.raisedBy.id === user?.id;
  const hasProblemPhoto = ticket.photos.some(({ type }) => type === 'PROBLEM');

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">
            {ticket.asset.name}, {localName(ticket.problem)}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[15px] text-ink-muted">
            <span>{ticket.ticketNo}</span>
            <TicketStatusBadge status={ticket.status} />
            <UrgentBadge priority={ticket.priority} />
            <span className={cn('font-semibold', isLate && 'text-danger-ink')}>{time}</span>
          </div>
        </div>
        {report && (
          <Link href={reportPage(report.reportNo)} className={buttonStyles({ variant: 'outline' })}>
            {t('openReport')}
          </Link>
        )}
      </header>
      {photoFailed && !hasProblemPhoto && <Alert>{t('photoFailed')}</Alert>}
      <TicketActions ticket={ticket} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Facts ticket={ticket} />
          <StandbyPanel ticket={ticket} />
          {(mayShowProblem || hasProblemPhoto) && (
            <section className="rounded-lg bg-surface p-6">
              <TicketPhotos ticket={ticket} types={['PROBLEM']} canAdd={mayShowProblem} />
            </section>
          )}
          <EarlierSolutions ticket={ticket} />
          {report && mayEdit && <ReportForm ticket={ticket} report={report} />}
          {report && !mayEdit && (report.workDone || report.diagnosis) && (
            <section className="flex flex-col gap-3 rounded-lg bg-surface p-6 text-[15px]">
              <h2 className="text-lg font-bold">
                {t('reportTitle', { reportNo: report.reportNo })}
              </h2>
              <dl className="flex flex-col gap-3">
                <Fact label={t('diagnosis')}>{report.diagnosis}</Fact>
                <Fact label={t('workDone')}>{report.workDone}</Fact>
                <Fact label={t('total')}>৳{formatMoney(report.totalCost)}</Fact>
              </dl>
            </section>
          )}
        </div>
        <TicketTimeline logs={ticket.logs} />
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div className="min-w-0">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="font-semibold break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

function Facts({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations();
  const can = useCan();
  const duration = useDuration();
  const { asset } = ticket;
  return (
    <section className="rounded-lg bg-surface p-6">
      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3">
        <Fact label={t('assets.asset')}>
          {can('assets.view') ? (
            <Link href={assetPage(asset.assetCode)} className="text-brand-ink underline">
              {asset.name}
            </Link>
          ) : (
            asset.name
          )}
        </Fact>
        <Fact label={t('assets.code')}>
          <AssetCode code={asset.assetCode} />
        </Fact>
        <Fact label={t('tickets.place')}>
          {[ticket.department.name, asset.location ?? asset.employee].filter(Boolean).join(', ')}
        </Fact>
        <Fact label={t('tickets.raisedBy')}>{ticket.raisedBy.name}</Fact>
        <Fact label={t('tickets.raisedOn')}>{formatDateTime(ticket.createdAt)}</Fact>
        <Fact label={t('tickets.technician')}>
          {ticket.assignedTo?.name ?? t('tickets.nobodyYet')}
        </Fact>
        {ticket.status !== 'CLOSED' && (
          <Fact label={t('tickets.dueAt')}>{formatDateTime(ticket.dueAt)}</Fact>
        )}
        <Fact label={t('tickets.waitedFor')}>
          {ticket.waitingMinutes > 0 && duration(ticket.waitingMinutes)}
        </Fact>
        <Fact label={t('tickets.waitingFor')}>
          {ticket.waitingNote &&
            [
              ticket.waitingNote,
              ticket.waitingUntil && t('tickets.until', { date: formatDate(ticket.waitingUntil) }),
            ]
              .filter(Boolean)
              .join(', ')}
        </Fact>
        {ticket.description && (
          <div className="col-span-full">
            <Fact label={t('tickets.description')}>{ticket.description}</Fact>
          </div>
        )}
      </dl>
    </section>
  );
}
