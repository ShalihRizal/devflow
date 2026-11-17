import * as React from 'react';
import { cn } from '@/lib/utils';
import {
  CircleDashed,
  Circle,
  Clock,
  GitPullRequest,
  Eye,
  CheckCircle2,
  AlertCircle,
  XCircle,
  MessageCircleQuestion,
  Ban,
} from 'lucide-react';

export type AnyStatus =
  | 'BACKLOG'
  | 'TODO'
  | 'IN_PROGRESS'
  | 'CODE_REVIEW'
  | 'CLIENT_QA'
  | 'DONE'
  | 'OPEN'
  | 'IN_REVIEW'
  | 'NEEDS_INFO'
  | 'READY_FOR_QA'
  | 'RESOLVED'
  | 'REJECTED'
  | 'CLOSED';

interface StatusMeta {
  label: string;
  classes: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const STATUS_CONFIG: Record<string, StatusMeta> = {
  BACKLOG: {
    label: 'Backlog',
    classes: 'bg-surface-secondary text-text-secondary border-border',
    Icon: CircleDashed,
  },
  TODO: {
    label: 'To Do',
    classes: 'bg-info-soft text-info border-info/25',
    Icon: Circle,
  },
  IN_PROGRESS: {
    label: 'In Progress',
    classes: 'bg-primary-soft text-primary border-primary/25',
    Icon: Clock,
  },
  CODE_REVIEW: {
    label: 'Code Review',
    classes:
      'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25',
    Icon: GitPullRequest,
  },
  CLIENT_QA: {
    label: 'Client QA',
    classes: 'bg-warning-soft text-warning border-warning/25',
    Icon: Eye,
  },
  DONE: {
    label: 'Done',
    classes: 'bg-success-soft text-success border-success/25',
    Icon: CheckCircle2,
  },
  OPEN: {
    label: 'Open',
    classes: 'bg-danger-soft text-danger border-danger/25',
    Icon: AlertCircle,
  },
  IN_REVIEW: {
    label: 'In Review',
    classes: 'bg-warning-soft text-warning border-warning/25',
    Icon: Eye,
  },
  NEEDS_INFO: {
    label: 'Needs Clarification',
    classes: 'bg-warning-soft text-warning border-warning/35',
    Icon: MessageCircleQuestion,
  },
  READY_FOR_QA: {
    label: 'Ready for QA',
    classes:
      'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/25',
    Icon: Eye,
  },
  RESOLVED: {
    label: 'Resolved',
    classes: 'bg-success-soft text-success border-success/25',
    Icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Rejected',
    classes: 'bg-danger-soft text-danger border-danger/25',
    Icon: Ban,
  },
  CLOSED: {
    label: 'Closed',
    classes: 'bg-surface-secondary text-text-muted border-border',
    Icon: XCircle,
  },
};

export interface StatusBadgeProps {
  status: string;
  size?: 'xs' | 'sm';
  className?: string;
}

export function StatusBadge({
  status,
  size = 'sm',
  className,
}: StatusBadgeProps) {
  const key = status.toUpperCase();
  const meta = STATUS_CONFIG[key] || {
    label: status.replace(/_/g, ' '),
    classes: 'bg-surface-secondary text-text-secondary border-border',
    Icon: Circle,
  };
  const Icon = meta.Icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium border whitespace-nowrap rounded-md',
        size === 'xs' ? 'h-5 px-1.5 text-[11px]' : 'h-6 px-2 text-xs',
        meta.classes,
        className
      )}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
