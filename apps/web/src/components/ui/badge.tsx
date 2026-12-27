import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';

const styles = cva('inline-block rounded px-2 py-0.5 text-sm font-semibold whitespace-nowrap', {
  variants: {
    tone: {
      good: 'bg-brand-soft text-brand-ink',
      neutral: 'bg-surface-muted text-ink-muted',
      warn: 'bg-danger-soft text-danger-ink',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ tone, children }: VariantProps<typeof styles> & { children: ReactNode }) {
  return <span className={styles({ tone })}>{children}</span>;
}
