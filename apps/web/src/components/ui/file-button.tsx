import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { buttonStyles } from './button';

interface FileButtonProps {
  /** Such as image/*,application/pdf. */
  accept: string;
  onChoose: (file: File) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

/** A normal button that opens the file window. */
export function FileButton({ accept, onChoose, disabled, className, children }: FileButtonProps) {
  return (
    <label
      className={cn(
        buttonStyles({ variant: 'outline' }),
        'relative has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-ink',
        className,
      )}
    >
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        className="sr-only"
        onChange={({ target }) => {
          const file = target.files?.[0];
          if (file) onChoose(file);
          // Choosing the same file again must also count as a change.
          target.value = '';
        }}
      />
      {children}
    </label>
  );
}
