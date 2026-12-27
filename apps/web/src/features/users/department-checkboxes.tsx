import { useMasterOptions } from '@/features/setup/use-master';
import { Checkbox } from '@/components/ui/checkbox';

interface Props {
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  /** Shows every box as checked, whatever the value is. */
  allChecked?: boolean;
}

export function DepartmentCheckboxes({ value, onChange, disabled, allChecked = false }: Props) {
  const { data: departments = [] } = useMasterOptions('departments');
  return (
    <div className="flex flex-wrap gap-x-7 gap-y-3">
      {departments.map(({ id, name }) => (
        <Checkbox
          key={id}
          label={name}
          disabled={disabled || allChecked}
          checked={allChecked || value.includes(id)}
          onChange={({ target }) =>
            onChange(target.checked ? [...value, id] : value.filter((item) => item !== id))
          }
        />
      ))}
    </div>
  );
}
