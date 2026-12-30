import { dayBefore, formatDate } from '@ams/shared';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useErrorMessage } from '@/lib/use-error-message';
import { useTicketStep } from './ticket-api';

const DAYS = 60;

/** Stops the time limit until the part is here. */
export function WaitSheet({ ticketId, onClose }: { ticketId: string; onClose: () => void }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [note, setNote] = useState('');
  const [until, setUntil] = useState('');
  const send = useTicketStep(ticketId, 'wait', onClose);
  const days = Array.from({ length: DAYS }, (_, index) => dayBefore(-index));
  return (
    <Sheet title={t('tickets.waitTitle')} onClose={onClose}>
      {send.isError && <Alert>{errorMessage(send.error)}</Alert>}
      <Text color="inkMuted">{t('tickets.waitHint')}</Text>
      <TextField
        label={t('tickets.whichPart')}
        maxLength={200}
        value={note}
        onChangeText={setNote}
      />
      <SelectField
        label={t('tickets.expectedOn')}
        placeholder={t('mobile.notKnown')}
        options={[
          { value: '', label: t('mobile.notKnown') },
          ...days.map((day) => ({ value: day, label: formatDate(day) })),
        ]}
        value={until}
        onChange={setUntil}
      />
      <Button
        label={t('tickets.wait')}
        disabled={!note.trim()}
        isLoading={send.isPending}
        onPress={() => send.mutate({ note, until })}
      />
      <Button variant="link" label={t('common.back')} onPress={onClose} />
    </Sheet>
  );
}
