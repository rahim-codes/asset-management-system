import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/** Also usable on links: <Link className={buttonStyles({ variant: 'outline' })}>. */
export const buttonStyles = cva(
  'inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-on-brand hover:bg-brand-hover',
        outline: 'border border-brand-ink bg-surface text-brand-ink hover:bg-brand-soft',
        danger: 'border border-danger-ink bg-surface text-danger-ink hover:bg-danger-soft',
        link: 'text-brand-ink underline underline-offset-2',
      },
      size: { md: 'min-h-10 px-4 text-sm', lg: 'min-h-12 px-5 text-base', inline: 'text-[15px]' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonStyles> & { isLoading?: boolean };

export function Button({
  variant,
  size,
  isLoading = false,
  disabled,
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={cn(buttonStyles({ variant, size }), className)}
      {...props}
    />
  );
}
