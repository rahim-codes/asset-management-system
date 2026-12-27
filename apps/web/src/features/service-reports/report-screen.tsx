'use client';

import type { TicketDetail } from '@ams/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button, buttonStyles } from '@/components/ui/button';
import { useCan, useSession } from '@/features/auth/use-session';
import { reportPage, REPORTS_PATH, ticketPage } from '@/features/tickets/ticket-api';
import { TicketActions } from '@/features/tickets/ticket-actions';
import { TicketTimeline } from '@/features/tickets/ticket-timeline';
import { api } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { usePrintName } from '@/lib/use-print-name';
import { ReportPaper } from './report-paper';

export function ReportScreen({ reportNo }: { reportNo: string }) {
  const t = useTranslations('serviceReports');
  const errorMessage = useErrorMessage();
  const can = useCan();
  const { data: user } = useSession();
  const { data: ticket, error } = useQuery({
    queryKey: [REPORTS_PATH, 'one', reportNo],
    queryFn: () => api<TicketDetail>(reportPage(reportNo)),
  });
  usePrintName(reportNo);

  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (!ticket?.report || !user) return <p role="status">{t('loading')}</p>;
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('reportTitle', { reportNo: ticket.report.reportNo })}
          description={t('forTicket', { ticketNo: ticket.ticketNo })}
          actions={
            <>
              <Link
                href={ticketPage(ticket.ticketNo)}
                className={buttonStyles({ variant: 'outline' })}
              >
                {t('backToTicket')}
              </Link>
              {can('service_reports.print') && (
                <Button onClick={() => window.print()}>{t('print')}</Button>
              )}
            </>
          }
        />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] print:block">
        <ReportPaper ticket={ticket} report={ticket.report} companyName={user.company.name} />
        <div className="flex flex-col gap-5 print:hidden">
          <StatusCard ticket={ticket} />
          <TicketActions ticket={ticket} />
          <TicketTimeline logs={ticket.logs} />
        </div>
      </div>
    </>
  );
}

function StatusCard({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations();
  const { status, waitingNote, closedAt } = ticket;
  const text = {
    OPEN: '',
    ASSIGNED: '',
    IN_PROGRESS: t('serviceReports.inProgress', { name: ticket.technician?.name ?? '' }),
    WAITING_APPROVAL: t('serviceReports.waitingApproval'),
    WAITING_PARTS: waitingNote,
    AT_VENDOR: waitingNote,
    RESOLVED: t('serviceReports.mustConfirm', {
      name: ticket.raisedBy.name,
      days: ticket.autoCloseDays,
    }),
    CLOSED: closedAt && t('serviceReports.closedOn', { date: formatDate(closedAt) }),
  }[status];
  return (
    <section className="rounded-lg bg-panel p-6 text-white">
      <h2 className="text-sm text-panel-muted">{t('serviceReports.status')}</h2>
      <p className="text-2xl font-bold">{t(`tickets.status.${status}`)}</p>
      {text && <p className="mt-1 text-[15px] text-panel-ink">{text}</p>}
    </section>
  );
}
