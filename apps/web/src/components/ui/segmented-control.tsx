import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; lang?: string }[];
  onChange: (value: T) => void;
}

/** One choice out of a few. Made for the dark side panel. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex overflow-hidden rounded-md border border-panel-line"
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            lang={option.lang}
            aria-pressed={isSelected}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[13px] font-semibold -outline-offset-2 transition-colors',
              isSelected ? 'bg-white text-[#12262b]' : 'text-panel-ink hover:bg-panel-hover',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
