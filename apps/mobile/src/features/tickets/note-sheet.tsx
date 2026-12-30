import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { TextArea } from '@/components/ui/text-area';
import { useErrorMessage } from '@/lib/use-error-message';
import { useTicketStep } from './ticket-api';

interface NoteSheetProps {
  ticketId: string;
  /** Last part of the API path. */
  step: string;
  title: string;
  label: string;
  saveLabel: string;
  isRequired?: boolean;
  /** What the API gets. Most steps take the note as it is. */
  toBody?: (note: string) => object;
  onClose: () => void;
}

/** A step that needs a few words: why it is refused, cancelled or not fixed yet. */
export function NoteSheet({
  ticketId,
  step,
  title,
  label,
  saveLabel,
  isRequired = true,
  toBody = (note) => ({ note }),
  onClose,
}: NoteSheetProps) {
  const t = useTranslations('common');
  const errorMessage = useErrorMessage();
  const [note, setNote] = useState('');
  const send = useTicketStep(ticketId, step, onClose);
  return (
    <Sheet title={title} onClose={onClose}>
      {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
      <TextArea label={label} maxLength={500} value={note} onChangeText={setNote} autoFocus />
      <Button
        label={saveLabel}
        disabled={isRequired && !note.trim()}
        isLoading={send.isPending}
        onPress={() => send.mutate(toBody(note))}
      />
      <Button variant="link" label={t('back')} onPress={onClose} />
    </Sheet>
  );
}
