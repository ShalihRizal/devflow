import * as React from 'react';
import { cn } from '@/lib/utils';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUp,
  Minus,
  ArrowDown,
} from 'lucide-react';

export type AnyPriority =
  | 'LOW'
  | 'MEDIUM'
  | 'NORMAL'
  | 'HIGH'
  | 'URGENT'
  | 'BLOCKER';

interface PriorityMeta {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const PRIORITY_CONFIG: Record<string, PriorityMeta> = {
  LOW: {
    label: 'Low',
    classes: 'text-text-secondary bg-surface-secondary border-border',
    Icon: ArrowDown,
  },
  MEDIUM: {
    label: 'Medium',
    classes: 'text-info bg-info-soft border-info/20',
    Icon: Minus,
  },
  NORMAL: {
    label: 'Normal',
    classes: 'text-info bg-info-soft border-info/20',
    Icon: Minus,
  },
  HIGH: {
    label: 'High',
    classes: 'text-warning bg-warning-soft border-warning/25',
    Icon: ArrowUp,
  },
  URGENT: {
    label: 'Urgent',
    classes: 'text-danger bg-danger-soft border-danger/25',
    Icon: AlertTriangle,
  },
  BLOCKER: {
    label: 'Blocker',
    classes: 'text-danger bg-danger-soft border-danger/35 font-semibold',
    Icon: AlertOctagon,
  },
};

export interface PriorityIndicatorProps {
  priority: string;
  compact?: boolean;
  className?: string;
}

export function PriorityIndicator({
  priority,
  compact = false,
  className,
}: PriorityIndicatorProps) {
  const key = priority.toUpperCase();
  const meta = PRIORITY_CONFIG[key] || PRIORITY_CONFIG.MEDIUM;
  const Icon = meta.Icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 font-medium border rounded-md whitespace-nowrap',
        compact ? 'h-5 px-1.5 text-[11px]' : 'h-6 px-2 text-xs',
        meta.classes,
        className
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
