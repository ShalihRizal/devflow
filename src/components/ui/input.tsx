import * as React from 'react';
import { cn } from '@/lib/utils';
import { Search, X } from 'lucide-react';

const baseFieldClasses =
  'w-full rounded-lg bg-surface border border-border text-[13px] text-text-primary placeholder:text-text-muted transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary disabled:opacity-50 disabled:cursor-not-allowed';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  inputSize?: 'sm' | 'md';
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, inputSize = 'md', type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          baseFieldClasses,
          inputSize === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  shortcutHint?: string;
  onClear?: () => void;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ className, shortcutHint, value, onClear, ...props }, ref) => {
    const hasValue = typeof value === 'string' && value.length > 0;

    return (
      <div className={cn('relative flex items-center', className)}>
        <Search
          className="w-3.5 h-3.5 text-text-muted absolute left-2.5 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className={cn(
            baseFieldClasses,
            'h-8 pl-8 text-xs',
            hasValue || shortcutHint ? 'pr-12' : 'pr-3'
          )}
          {...props}
        />
        {hasValue && onClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear search"
            className="absolute right-2 p-0.5 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : shortcutHint ? (
          <kbd
            aria-hidden="true"
            className="absolute right-2 px-1.5 py-0.5 text-[10px] font-mono text-text-muted bg-surface-secondary border border-border rounded pointer-events-none"
          >
            {shortcutHint}
          </kbd>
        ) : null}
      </div>
    );
  }
);
SearchInput.displayName = 'SearchInput';

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  selectSize?: 'sm' | 'md';
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, selectSize = 'md', children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          baseFieldClasses,
          selectSize === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3',
          'cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </select>
    );
  }
);
Select.displayName = 'Select';

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(baseFieldClasses, 'px-3 py-2 min-h-[84px]', className)}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'Textarea';
