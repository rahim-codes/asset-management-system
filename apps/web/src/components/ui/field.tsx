import type { ReactNode } from 'react';

interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export const controlStyles =
  'h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-[15px] placeholder:text-ink-muted aria-invalid:border-danger-ink disabled:opacity-60';

/** Attributes that connect an input with its hint and error for screen readers. */
export const describedBy = ({ id, hint, error }: Pick<FieldProps, 'id' | 'hint' | 'error'>) => ({
  id,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error || hint ? `${id}-note` : undefined,
});

export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-semibold">
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          className={error ? 'text-sm text-danger-ink' : 'text-sm text-ink-muted'}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
