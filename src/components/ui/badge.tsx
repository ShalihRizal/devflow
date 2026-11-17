import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 font-medium whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary:
          'bg-surface-secondary text-text-secondary border border-border',
        outline:
          'border border-border bg-surface text-text-secondary',
        'primary-light':
          'border border-primary/20 bg-primary-soft text-primary',
        'success-light':
          'border border-success/25 bg-success-soft text-success',
        'warning-light':
          'border border-warning/25 bg-warning-soft text-warning',
        'destructive-light':
          'border border-danger/25 bg-danger-soft text-danger',
        'info-light':
          'border border-info/25 bg-info-soft text-info',
        'purple-light':
          'border border-purple-500/25 bg-purple-500/10 text-purple-700 dark:text-purple-300',
        'primary-outline':
          'border border-primary/35 bg-surface text-primary',
        'destructive-outline':
          'border border-danger/35 bg-surface text-danger',
        'warning-outline':
          'border border-warning/35 bg-surface text-warning',
        'success-outline':
          'border border-success/35 bg-surface text-success',
      },
      size: {
        xs: 'h-5 px-1.5 text-[11px] rounded-md',
        sm: 'h-5.5 px-2 text-xs rounded-md',
        default: 'h-6 px-2.5 text-xs rounded-md',
        lg: 'h-7 px-3 text-[13px] rounded-lg',
        pill: 'h-5.5 px-2.5 text-[11px] rounded-full',
      },
    },
    defaultVariants: {
      variant: 'outline',
      size: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return (
    <span
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
}
