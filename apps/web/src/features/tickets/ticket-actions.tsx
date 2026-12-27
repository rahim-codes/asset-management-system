import type { TicketAction, TicketDetail } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { GatePassDialog } from '@/features/gate-pass/gate-pass-dialog';
import { TicketReturnDialog } from '@/features/gate-pass/return-dialog';
import { formatMoney } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { AssignDialog } from './assign-dialog';
import { NoteDialog, WaitDialog } from './step-dialogs';
import { useTicketStep } from './ticket-api';

type OpenDialog = 'assign' | 'wait' | 'reject' | 'reopen' | 'cancel' | 'send' | 'return';

/**
 * The buttons for what can happen next. The API decides which ones this user gets.
 * What belongs to the service report (save, finish, ask for approval) is in ReportForm.
 */
export function TicketActions({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const tg = useTranslations('gatePass');
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const close = () => setOpen(null);
  const start = useTicketStep(ticket.id, 'start');
  const resume = useTicketStep(ticket.id, 'resume');
  const confirm = useTicketStep(ticket.id, 'confirm');
  const approve = useTicketStep(ticket.id, 'decide');

  const steps = [start, resume, confirm, approve];
  const error = steps.find((step) => step.isError)?.error;
  const isBusy = steps.some((step) => step.isPending);
  const may = (action: TicketAction) => ticket.actions.includes(action);
  const { approval } = ticket;

  const buttons = (
    <>
      {may('CONFIRM') && (
        <Button isLoading={isBusy} onClick={() => confirm.mutate()}>
          {t('confirm')}
        </Button>
      )}
      {may('REOPEN') && (
        <Button variant="danger" onClick={() => setOpen('reopen')}>
          {t('reopen')}
        </Button>
      )}
      {may('START') && (
        <Button isLoading={isBusy} onClick={() => start.mutate()}>
          {t('start')}
        </Button>
      )}
      {may('RESUME') && (
        <Button isLoading={isBusy} onClick={() => resume.mutate()}>
          {t('resume')}
        </Button>
      )}
      {may('ASSIGN') && (
        <Button
          variant={ticket.assignedTo ? 'outline' : 'primary'}
          onClick={() => setOpen('assign')}
        >
          {t(ticket.assignedTo ? 'reassign' : 'assign')}
        </Button>
      )}
      {may('WAIT') && (
        <Button variant="outline" onClick={() => setOpen('wait')}>
          {t('wait')}
        </Button>
      )}
      {may('SEND_TO_VENDOR') && (
        <Button variant="outline" onClick={() => setOpen('send')}>
          {tg('sendTitle')}
        </Button>
      )}
      {may('RETURN_FROM_VENDOR') && (
        <Button onClick={() => setOpen('return')}>{tg('cameBack')}</Button>
      )}
      {may('CANCEL') && (
        <Button variant="outline" onClick={() => setOpen('cancel')}>
          {t('cancel')}
        </Button>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-4 print:hidden">
      {error && <Alert>{errorMessage(error)}</Alert>}
      {may('DECIDE') && approval && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border-2 border-brand bg-surface p-5">
          <div className="min-w-0 text-[15px]">
            <h2 className="text-lg font-bold">
              {t('approveTitle', { amount: formatMoney(approval.amount) })}
            </h2>
            <p className="text-ink-muted">
              {t('askedBy', {
                name: approval.requestedBy.name,
                limit: formatMoney(ticket.approvalLimit),
              })}
            </p>
            {approval.note && <p className="break-words">{approval.note}</p>}
          </div>
          <div className="flex gap-2.5">
            <Button isLoading={isBusy} onClick={() => approve.mutate({ isApproved: true })}>
              {t('approve')}
            </Button>
            <Button variant="danger" onClick={() => setOpen('reject')}>
              {t('reject')}
            </Button>
          </div>
        </section>
      )}
      <div className="flex flex-wrap gap-2.5 empty:hidden">{buttons}</div>

      {open === 'assign' && <AssignDialog ticket={ticket} onClose={close} />}
      {open === 'wait' && <WaitDialog ticket={ticket} onClose={close} />}
      {open === 'send' && <GatePassDialog kind="repair" ticketId={ticket.id} onClose={close} />}
      {open === 'return' && (
        <TicketReturnDialog assetCode={ticket.asset.assetCode} onClose={close} />
      )}
      {open === 'reject' && (
        <NoteDialog
          ticket={ticket}
          step="decide"
          title={t('rejectTitle')}
          label={t('rejectReason')}
          saveLabel={t('reject')}
          toBody={(reason) => ({ isApproved: false, reason })}
          onClose={close}
        />
      )}
      {open === 'reopen' && (
        <NoteDialog
          ticket={ticket}
          step="reopen"
          title={t('reopenTitle')}
          label={t('stillWrong')}
          saveLabel={t('reopen')}
          toBody={(note) => ({ note })}
          onClose={close}
        />
      )}
      {open === 'cancel' && (
        <NoteDialog
          ticket={ticket}
          step="cancel"
          title={t('cancelTitle')}
          label={t('cancelReason')}
          saveLabel={t('cancel')}
          toBody={(note) => ({ note })}
          onClose={close}
        />
      )}
    </div>
  );
}
