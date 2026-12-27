import type { TicketDetail } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { TextArea } from '@/components/ui/text-area';
import { TextField } from '@/components/ui/text-field';
import { today } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useTicketStep } from './ticket-api';

interface NoteDialogProps {
  ticket: TicketDetail;
  /** Last part of the API path. */
  step: string;
  title: string;
  label: string;
  saveLabel: string;
  isRequired?: boolean;
  toBody: (note: string) => object;
  onClose: () => void;
}

/** A step that needs a few words: why it is refused, cancelled or not fixed yet. */
export function NoteDialog({
  ticket,
  step,
  title,
  label,
  saveLabel,
  isRequired = true,
  toBody,
  onClose,
}: NoteDialogProps) {
  const errorMessage = useErrorMessage();
  const [note, setNote] = useState('');
  const send = useTicketStep(ticket.id, step, onClose);
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim() || !isRequired) send.mutate(toBody(note));
        }}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        <TextArea
          label={label}
          required={isRequired}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={saveLabel} />
      </form>
    </Dialog>
  );
}

/** Stops the time limit until the part is here. A repair at a vendor starts with a gate pass. */
export function WaitDialog({ ticket, onClose }: { ticket: TicketDetail; onClose: () => void }) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const [note, setNote] = useState('');
  const [until, setUntil] = useState('');
  const send = useTicketStep(ticket.id, 'wait', onClose);
  return (
    <Dialog title={t('waitTitle')} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim()) send.mutate({ note, until });
        }}
      >
        {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
        <p className="text-[15px] text-ink-muted">{t('waitHint')}</p>
        <TextField
          required
          maxLength={200}
          label={t('whichPart')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <TextField
          type="date"
          min={today()}
          label={t('expectedOn')}
          value={until}
          onChange={(event) => setUntil(event.target.value)}
        />
        <FormActions isSaving={send.isPending} onCancel={onClose} saveLabel={t('wait')} />
      </form>
    </Dialog>
  );
}
