import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlStyles, describedBy, Field } from './field';

type TextFieldProps = ComponentProps<'input'> & { label: string; hint?: string; error?: string };

export function TextField({ label, hint, error, className, ...props }: TextFieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        {...describedBy({ id, hint, error })}
        className={cn(controlStyles, className)}
        {...props}
      />
    </Field>
  );
}
