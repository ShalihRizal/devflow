'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Loader2,
  X,
  Inbox,
  RefreshCw,
} from 'lucide-react';
import { Button } from './button';

export interface ToastMessage {
  id: string;
  message: string;
  variant?: 'info' | 'success' | 'warning' | 'error';
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-success shrink-0" />,
          warning: <AlertTriangle className="w-4 h-4 text-warning shrink-0" />,
          error: <AlertCircle className="w-4 h-4 text-danger shrink-0" />,
          info: <Info className="w-4 h-4 text-info shrink-0" />,
        };
        const icon = iconMap[toast.variant || 'info'];

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-surface border border-border shadow-overlay text-[13px] font-medium text-text-primary"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {icon}
              <span className="truncate">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      className={cn('w-4 h-4 animate-spin text-primary', className)}
      aria-hidden="true"
    />
  );
}

export function LoadingState({
  label = 'Loading workspace data...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center py-16 px-4 text-center gap-2.5 text-text-secondary',
        className
      )}
    >
      <Spinner className="w-6 h-6" />
      <p className="text-[13px] font-medium">{label}</p>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-md bg-surface-hover border border-border-subtle',
        className
      )}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="p-4 rounded-lg border border-border bg-surface space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-5 w-16" />
      </div>
      <Skeleton className="h-3.5 w-4/5" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  );
}

export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <div className="rounded-lg border border-border bg-surface divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="p-3.5 flex items-center justify-between gap-4">
          <Skeleton className="h-4 w-2/5" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-20" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4 rounded-lg border border-dashed border-border bg-surface-secondary/50">
      <div className="w-10 h-10 rounded-lg bg-surface border border-border flex items-center justify-center text-text-muted mb-3">
        {icon || <Inbox className="w-5 h-5" />}
      </div>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      {description && (
        <p className="text-xs text-text-secondary max-w-sm mt-1 leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center py-12 px-4 rounded-lg border border-danger/25 bg-danger-soft/50"
    >
      <div className="w-10 h-10 rounded-lg bg-surface border border-danger/25 flex items-center justify-center text-danger mb-3">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
      <p className="text-xs text-text-secondary max-w-md mt-1 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          className="mt-4"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </Button>
      )}
    </div>
  );
}
