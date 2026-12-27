import { TICKET_PRIORITIES, type TicketPriority, type TicketRow } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { FormActions } from '@/components/ui/form-actions';
import { SelectField } from '@/components/ui/select-field';
import { useErrorMessage } from '@/lib/use-error-message';
import { useTechnicians, useTicketStep } from './ticket-api';

/** FR-16: who does it, and how fast. */
export function AssignDialog({ ticket, onClose }: { ticket: TicketRow; onClose: () => void }) {
  const t = useTranslations('tickets');
  const errorMessage = useErrorMessage();
  const { data: technicians, error } = useTechnicians();
  const [technicianId, setTechnicianId] = useState(ticket.assignedTo?.id ?? '');
  const [priority, setPriority] = useState<TicketPriority>(ticket.priority);
  const assign = useTicketStep(ticket.id, 'assign', onClose);
  const failure = error ?? assign.error;
  return (
    <Dialog title={t('assignTitle', { ticketNo: ticket.ticketNo })} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          assign.mutate({ technicianId, priority });
        }}
      >
        {failure && <Alert>{errorMessage(failure)}</Alert>}
        {technicians?.length === 0 && <Alert>{t('noTechnicians')}</Alert>}
        <SelectField
          required
          label={t('technician')}
          placeholder={t('chooseTechnician')}
          // A select box can only show a saved value it has an option for.
          key={technicians ? 'ready' : 'loading'}
          options={(technicians ?? []).map(({ id, name, title }) => ({
            value: id,
            label: `${name}, ${title}`,
          }))}
          value={technicianId}
          onChange={(event) => setTechnicianId(event.target.value)}
        />
        <SelectField
          label={t('priority')}
          options={TICKET_PRIORITIES.map((key) => ({ value: key, label: t(`priorities.${key}`) }))}
          value={priority}
          onChange={(event) => setPriority(event.target.value as TicketPriority)}
        />
        <FormActions isSaving={assign.isPending} onCancel={onClose} saveLabel={t('assign')} />
      </form>
    </Dialog>
  );
}
