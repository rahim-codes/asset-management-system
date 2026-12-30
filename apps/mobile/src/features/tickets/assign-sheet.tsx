import { TICKET_PRIORITIES, type TicketPriority, type TicketRow } from '@ams/shared';
import { useState } from 'react';
import { useTranslations } from 'use-intl';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Choice } from '@/components/ui/choice';
import { QueryState } from '@/components/ui/query-state';
import { SelectField } from '@/components/ui/select-field';
import { Sheet } from '@/components/ui/sheet';
import { useErrorMessage } from '@/lib/use-error-message';
import { useTechnicians, useTicketStep } from './ticket-api';

/** FR-16: who does it, and how fast. */
export function AssignSheet({ ticket, onClose }: { ticket: TicketRow; onClose: () => void }) {
  const t = useTranslations('tickets');
  const tCommon = useTranslations('common');
  const errorMessage = useErrorMessage();
  const technicians = useTechnicians();
  const [technicianId, setTechnicianId] = useState(ticket.assignedTo?.id ?? '');
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const assign = useTicketStep(ticket.id, 'assign', onClose);
  return (
    <Sheet title={t('assignTitle', { ticketNo: ticket.ticketNo })} onClose={onClose}>
      {assign.isError && <Alert>{errorMessage(assign.error)}</Alert>}
      {!technicians.data && <QueryState query={technicians} />}
      {technicians.data?.length === 0 && <Alert>{t('noTechnicians')}</Alert>}
      {technicians.data && (
        <SelectField
          label={t('technician')}
          placeholder={t('chooseTechnician')}
          options={technicians.data.map(({ id, name, title }) => ({
            value: id,
            label: `${name}, ${title}`,
          }))}
          value={technicianId}
          onChange={setTechnicianId}
        />
      )}
      <Choice
        label={t('priority')}
        value={priority}
        options={TICKET_PRIORITIES.map((key) => ({ value: key, label: t(`priorities.${key}`) }))}
        onChange={setPriority}
      />
      <Button
        label={t('assign')}
        disabled={!technicianId}
        isLoading={assign.isPending}
        onPress={() => assign.mutate({ technicianId, priority })}
      />
      <Button variant="link" label={tCommon('back')} onPress={onClose} />
    </Sheet>
  );
}
