import { TICKET_PRIORITIES } from '@ams/shared';
import { useTranslations } from 'next-intl';
import { SelectField } from '@/components/ui/select-field';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import { useTechnicians } from './ticket-api';

export type TicketFilterName = 'departmentId' | 'technicianId' | 'priority';

interface TicketFiltersProps<T extends Partial<Record<TicketFilterName, string>>> {
  value: T;
  onChange: (part: Partial<Record<TicketFilterName, string>>) => void;
}

/** Shows a select box for each filter that `value` has. */
export function TicketFilters<T extends Partial<Record<TicketFilterName, string>>>({
  value,
  onChange,
}: TicketFiltersProps<T>) {
  const t = useTranslations();
  const localName = useLocalName();
  const { data: departments = [] } = useMasterOptions('departments');
  const { data: technicians = [] } = useTechnicians();
  const filters = [
    {
      name: 'departmentId',
      label: t('common.department'),
      options: departments.map((row) => ({ value: row.id, label: localName(row) })),
    },
    {
      name: 'technicianId',
      label: t('tickets.technician'),
      options: technicians.map((row) => ({ value: row.id, label: row.name })),
    },
    {
      name: 'priority',
      label: t('tickets.priority'),
      options: TICKET_PRIORITIES.map((key) => ({
        value: key,
        label: t(`tickets.priorities.${key}`),
      })),
    },
  ] as const;
  return filters
    .filter(({ name }) => value[name] !== undefined)
    .map(({ name, label, options }) => (
      <SelectField
        key={name}
        label={label}
        placeholder={t('common.all')}
        options={[...options]}
        value={value[name]}
        onChange={(event) => onChange({ [name]: event.target.value })}
      />
    ));
}
