import { cn } from '@/lib/cn';

interface StatProps {
  label: string;
  value: string;
  isLarge?: boolean;
  /** Something that needs attention. */
  isBad?: boolean;
}

export function Stat({ label, value, isLarge = false, isBad = false }: StatProps) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-[15px] text-ink-muted">{label}</dt>
      <dd
        className={cn(
          'leading-tight font-bold',
          isLarge ? 'text-3xl sm:text-4xl' : 'text-2xl',
          isBad && 'text-danger-ink',
        )}
      >
        {value}
      </dd>
    </div>
  );
}
