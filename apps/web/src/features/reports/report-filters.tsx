import { useTranslations } from 'next-intl';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useLocalName, useMasterOptions } from '@/features/setup/use-master';
import type { FilterValues } from './report-api';

const LISTS = [
  ['branchId', 'branches', 'branch'],
  ['departmentId', 'departments', 'department'],
  ['categoryId', 'categories', 'category'],
] as const;

interface ReportFiltersProps {
  value: FilterValues;
  /** What the two days mean in the chosen report. */
  dates: 'purchase' | 'work';
  onChange: (part: FilterValues) => void;
}

/** The same five filters for every report (SRS section 7). */
export function ReportFilters({ value, dates, onChange }: ReportFiltersProps) {
  const t = useTranslations();
  const localName = useLocalName();
  const options = {
    branches: useMasterOptions('branches').data ?? [],
    departments: useMasterOptions('departments').data ?? [],
    categories: useMasterOptions('categories').data ?? [],
  };
  return (
    <div className="mb-5 grid grid-cols-2 gap-4 md:grid-cols-5 print:hidden">
      <TextField
        type="date"
        label={t(dates === 'purchase' ? 'reports.boughtFrom' : 'audit.from')}
        value={value.from ?? ''}
        max={value.to || undefined}
        onChange={(event) => onChange({ from: event.target.value })}
      />
      <TextField
        type="date"
        label={t(dates === 'purchase' ? 'reports.boughtTo' : 'audit.to')}
        value={value.to ?? ''}
        min={value.from || undefined}
        onChange={(event) => onChange({ to: event.target.value })}
      />
      {LISTS.map(([name, list, label]) => (
        <SelectField
          key={name}
          label={t(`setup.fields.${label}`)}
          placeholder={t('common.all')}
          options={options[list].map((row) => ({ value: row.id, label: localName(row) }))}
          value={value[name] ?? ''}
          onChange={(event) => onChange({ [name]: event.target.value })}
        />
      ))}
    </div>
  );
}
