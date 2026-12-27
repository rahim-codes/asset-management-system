'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

const tabStyles = (isCurrent: boolean) =>
  cn(
    'rounded-md border px-4 py-2 text-[15px] font-semibold',
    isCurrent
      ? 'border-brand bg-brand text-on-brand'
      : 'border-line-strong bg-surface hover:bg-brand-soft',
  );

/** Tabs that open another page. */
export function LinkTabs({
  label,
  tabs,
}: {
  label: string;
  tabs: { href: string; label: string }[];
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="mb-5 flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const isCurrent = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isCurrent ? 'page' : undefined}
            className={tabStyles(isCurrent)}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

interface FilterTabsProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Tabs that filter what is already on the page. */
export function FilterTabs<T extends string>({
  label,
  value,
  options,
  onChange,
}: FilterTabsProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={tabStyles(option.value === value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
