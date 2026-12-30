import type { TicketAction, TicketDetail } from '@ams/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useErrorMessage } from '@/lib/use-error-message';
import { AssignSheet } from './assign-sheet';
import { NoteSheet } from '@/components/note-sheet';
import { ticketStepPath, useTicketStep } from './ticket-api';
import { WaitSheet } from './wait-sheet';

/** Buttons of this card. Sending to a vendor needs a gate pass, which is made in the web app. */
const SHOWN = [
  'CONFIRM',
  'REOPEN',
  'START',
  'RESUME',
  'ASSIGN',
  'WAIT',
  'CANCEL',
] as const satisfies TicketAction[];

/**
 * The buttons for what can happen next. The API decides which ones this user gets.
 * What belongs to the service report (save, finish, ask for approval) is in ReportForm.
 */
export function TicketActions({ ticket }: { ticket: TicketDetail }) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const [open, setOpen] = useState<'assign' | 'wait' | 'reopen' | 'cancel' | null>(null);
  const confirm = useTicketStep(ticket.id, 'confirm');
  const start = useTicketStep(ticket.id, 'start');
  const resume = useTicketStep(ticket.id, 'resume');
  const may = (action: (typeof SHOWN)[number]) => ticket.actions.includes(action);
  const close = () => setOpen(null);
  const error = [confirm, start, resume].find((step) => step.isError)?.error;

  if (!error && !SHOWN.some(may)) return null;
  return (
    <View style={styles.column}>
      {error && <Alert>{errorMessage(error)}</Alert>}
      {may('CONFIRM') && (
        <Button
          label={t('confirm')}
          isLoading={confirm.isPending}
          onPress={() => confirm.mutate()}
        />
      )}
      {may('REOPEN') && (
        <Button variant="danger" label={t('reopen')} onPress={() => setOpen('reopen')} />
      )}
      {may('START') && (
        <Button label={t('start')} isLoading={start.isPending} onPress={() => start.mutate()} />
      )}
      {may('RESUME') && (
        <Button label={t('resume')} isLoading={resume.isPending} onPress={() => resume.mutate()} />
      )}
      {may('ASSIGN') && (
        <Button
          variant={ticket.assignedTo ? 'outline' : 'primary'}
          label={t(ticket.assignedTo ? 'reassign' : 'assign')}
          onPress={() => setOpen('assign')}
        />
      )}
      {may('WAIT') && (
        <Button variant="outline" label={t('wait')} onPress={() => setOpen('wait')} />
      )}
      {may('CANCEL') && (
        <Button variant="outline" label={t('cancel')} onPress={() => setOpen('cancel')} />
      )}
      {open === 'assign' && <AssignSheet ticket={ticket} onClose={close} />}
      {open === 'wait' && <WaitSheet ticketId={ticket.id} onClose={close} />}
      {open === 'reopen' && (
        <NoteSheet
          path={ticketStepPath(ticket.id, 'reopen')}
          title={t('reopenTitle')}
          label={t('stillWrong')}
          saveLabel={t('reopen')}
          onClose={close}
        />
      )}
      {open === 'cancel' && (
        <NoteSheet
          path={ticketStepPath(ticket.id, 'cancel')}
          title={t('cancelTitle')}
          label={t('cancelReason')}
          saveLabel={t('cancel')}
          onClose={close}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ column: { gap: 12 } });
