import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg text-[13px] font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 select-none',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs border border-transparent',
        default:
          'bg-primary text-primary-foreground hover:bg-primary-hover shadow-xs border border-transparent',
        secondary:
          'bg-surface text-text-primary border border-border hover:bg-surface-hover shadow-xs',
        outline:
          'bg-transparent text-text-primary border border-border hover:bg-surface-hover',
        ghost:
          'bg-transparent text-text-secondary hover:text-text-primary hover:bg-surface-hover',
        danger:
          'bg-danger text-white hover:opacity-90 shadow-xs border border-transparent',
        destructive:
          'bg-danger text-white hover:opacity-90 shadow-xs border border-transparent',
        'destructive-soft':
          'bg-danger-soft text-danger border border-danger/20 hover:bg-danger/15',
        success:
          'bg-success text-white hover:opacity-90 shadow-xs border border-transparent',
      },
      size: {
        default: 'h-8 px-3',
        xs: 'h-7 px-2 text-xs rounded-md',
        sm: 'h-8 px-2.5 text-xs rounded-md',
        md: 'h-8 px-3 text-[13px]',
        lg: 'h-9 px-4 text-sm',
        icon: 'h-8 w-8 p-0',
        'icon-sm': 'h-7 w-7 p-0 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => {
    return (
      <button
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
