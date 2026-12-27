import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type CheckboxProps = Omit<ComponentProps<'input'>, 'type'> & { label: string };

export function Checkbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label className={cn('inline-flex items-center gap-2.5 text-[15px]', className)}>
      <input type="checkbox" className="size-5 accent-brand" {...props} />
      {label}
    </label>
  );
}
