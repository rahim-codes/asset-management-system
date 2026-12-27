import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlStyles, describedBy, Field } from './field';

export interface SelectOption {
  value: string;
  label: string;
}

type SelectFieldProps = ComponentProps<'select'> & {
  label: string;
  options: SelectOption[];
  /** Text of the empty first choice. Leave out when a choice is always set. */
  placeholder?: string;
  hint?: string;
  error?: string;
};

export function SelectField({
  label,
  options,
  placeholder,
  hint,
  error,
  className,
  ...props
}: SelectFieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <select
        {...describedBy({ id, hint, error })}
        className={cn(controlStyles, className)}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
