import { useId, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { controlStyles, describedBy, Field } from './field';

type TextAreaProps = ComponentProps<'textarea'> & { label: string; hint?: string; error?: string };

export function TextArea({ label, hint, error, className, ...props }: TextAreaProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <textarea
        rows={3}
        {...describedBy({ id, hint, error })}
        className={cn(controlStyles, 'h-auto py-2.5', className)}
        {...props}
      />
    </Field>
  );
}
