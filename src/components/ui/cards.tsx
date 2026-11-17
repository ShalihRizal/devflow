import * as React from 'react';
import Link from 'next/link';
import { Card } from './card';
import { StatusBadge } from './status-badge';
import { PriorityIndicator } from './priority-indicator';
import { Badge } from './badge';
import { Button } from './button';
import { ProjectDTO, TaskDTO, ClientDTO } from '@/lib/types';
import {
  ProjectHealthSummary,
  RepoSyncMeta,
  healthToneToBadgeVariant,
} from '@/lib/workspace-helpers';
import {
  GitBranch,
  ExternalLink,
  Calendar,
  CheckSquare,
  FolderGit2,
  Building2,
  RefreshCw,
  Copy,
  Check,
  ArrowUpRight,
  Flag,
  Clock,
  Pencil,
} from 'lucide-react';
import { format, formatDistanceToNow, isPast, isToday } from 'date-fns';

export interface MetricCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: React.ReactNode;
  accentClass?: string;
  href?: string;
  onClick?: () => void;
}

export function MetricCard({
  label,
  value,
  helper,
  icon,
  accentClass = 'text-primary',
  href,
  onClick,
}: MetricCardProps) {
  const inner = (
    <Card
      className={`p-4 flex items-start justify-between gap-3 h-full ${
        href || onClick
          ? 'group hover:border-border-strong hover:bg-surface-secondary/50 transition-colors cursor-pointer'
          : ''
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="text-xs font-medium text-text-secondary group-hover:text-text-primary transition-colors">
            {label}
          </p>
          {(href || onClick) && (
            <ArrowUpRight
              className="w-3 h-3 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity"
              aria-hidden="true"
            />
          )}
        </div>
        <p className="text-xl font-semibold text-text-primary mt-1 tabular-nums">
          {value}
        </p>
        {helper && (
          <p className="text-[11px] text-text-muted mt-1 truncate">{helper}</p>
        )}
      </div>
      {icon && (
        <div
          className={`w-8 h-8 rounded-md bg-surface-secondary border border-border flex items-center justify-center shrink-0 ${accentClass}`}
        >
          {icon}
        </div>
      )}
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        {inner}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="block w-full text-left rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        {inner}
      </button>
    );
  }

  return inner;
}

export interface ProjectCardProps {
  project: ProjectDTO;
  totalTasks: number;
  completedTasks: number;
  health?: ProjectHealthSummary;
  syncMeta?: RepoSyncMeta;
  onOpenBoard?: () => void;
  onEdit?: () => void;
  onSync?: () => void;
  syncing?: boolean;
}

export function ProjectCard({
  project,
  totalTasks,
  completedTasks,
  health,
  syncMeta,
  onOpenBoard,
  onEdit,
  onSync,
  syncing,
}: ProjectCardProps) {
  const pct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <Card className="p-4 flex flex-col justify-between gap-3.5 hover:border-border-strong transition-colors">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={`/projects/${project.id}`}
            className="flex items-center gap-2 min-w-0 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: project.color }}
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-text-primary group-hover:text-primary truncate transition-colors">
              {project.name}
            </h3>
          </Link>
          <div className="flex items-center gap-1.5 shrink-0">
            {health && (
              <Badge
                variant={healthToneToBadgeVariant(health.statusTone)}
                size="xs"
              >
                {health.statusLabel}
              </Badge>
            )}
          </div>
        </div>

        <p className="text-xs text-text-secondary line-clamp-2 min-h-[2rem]">
          {project.description || 'No project description recorded.'}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {project.client ? (
            <Badge variant="outline" size="xs">
              <Building2 className="w-2.5 h-2.5" aria-hidden="true" />
              {project.client.company || project.client.name}
            </Badge>
          ) : (
            <Badge variant="secondary" size="xs">
              Internal / Standalone
            </Badge>
          )}
          {project.githubRepo && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-md bg-surface-secondary border border-border text-text-secondary truncate max-w-full">
              <GitBranch className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
              <span className="truncate">{project.githubRepo}</span>
            </span>
          )}
          {project.githubAccount && (
            <Badge variant="primary-light" size="xs">
              @{project.githubAccount.username}
            </Badge>
          )}
          {syncMeta && syncMeta.state === 'FAILED' && (
            <Badge variant="destructive-light" size="xs">
              {syncMeta.label}
            </Badge>
          )}
        </div>

        {/* Upcoming Milestone & Last Activity Meta */}
        {(health?.nextMilestone || health?.lastActivityAt) && (
          <div className="pt-1 space-y-1 text-[11px] text-text-secondary">
            {health?.nextMilestone && (
              <p className="flex items-center gap-1.5 truncate">
                <Flag className="w-3 h-3 text-warning shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Next: <span className="font-medium text-text-primary">{health.nextMilestone.title}</span>
                  {health.nextMilestone.dueDate
                    ? ` · ${format(new Date(health.nextMilestone.dueDate), 'MMM d')}`
                    : ''}
                </span>
              </p>
            )}
            {health?.lastActivityAt && (
              <p className="flex items-center gap-1.5 text-text-muted">
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  Updated{' '}
                  {formatDistanceToNow(new Date(health.lastActivityAt), {
                    addSuffix: true,
                  })}
                </span>
              </p>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3 pt-3 border-t border-border-subtle">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-text-secondary">
            <span>Task completion</span>
            <span className="font-mono font-medium text-text-primary">
              {completedTasks}/{totalTasks} ({pct}%)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-surface-secondary overflow-hidden border border-border-subtle">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            {onSync && (
              <Button
                variant="secondary"
                size="xs"
                disabled={syncing}
                onClick={onSync}
              >
                <RefreshCw
                  className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`}
                />
                <span>{syncing ? 'Syncing' : 'Sync'}</span>
              </Button>
            )}
            {onEdit && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${project.name}`}
                onClick={onEdit}
              >
                <Pencil className="w-3 h-3" />
              </Button>
            )}
          </div>

          <div className="flex items-center gap-1">
            {onOpenBoard && (
              <Button variant="ghost" size="xs" onClick={onOpenBoard}>
                <span>Board</span>
              </Button>
            )}
            <Link
              href={`/projects/${project.id}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline px-2 py-1"
            >
              <span>Workspace</span>
              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}

export interface TaskCardProps {
  task: TaskDTO;
  onClick?: () => void;
}

export function TaskCard({ task, onClick }: TaskCardProps) {
  const completedSub = task.subtasks.filter((s) => s.completed).length;
  const dueDateObj = task.dueDate ? new Date(task.dueDate) : null;
  const isOverdue =
    dueDateObj &&
    isPast(dueDateObj) &&
    !isToday(dueDateObj) &&
    task.status !== 'DONE';

  return (
    <Card
      className="p-3.5 hover:border-border-strong transition-colors cursor-pointer"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-[11px] text-text-secondary">
            {task.project && (
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: task.project.color }}
                />
                {task.project.name}
              </span>
            )}
            {task.githubIssueNumber && (
              <span className="font-mono text-text-muted">
                #{task.githubIssueNumber}
              </span>
            )}
          </div>
          <h4 className="text-[13px] font-medium text-text-primary leading-snug">
            {task.title}
          </h4>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <PriorityIndicator priority={task.priority} compact />
          <StatusBadge status={task.status} size="xs" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border-subtle text-[11px] text-text-secondary">
        <div className="flex items-center gap-3">
          {task.subtasks.length > 0 && (
            <span className="inline-flex items-center gap-1 font-mono">
              <CheckSquare className="w-3 h-3 text-text-muted" />
              {completedSub}/{task.subtasks.length}
            </span>
          )}
          {task.originTicket && (
            <span className="inline-flex items-center gap-1 text-warning font-medium">
              <Building2 className="w-3 h-3" />
              Dept Req #{task.originTicket.ticketNumber}
            </span>
          )}
        </div>
        {dueDateObj && (
          <span
            className={`inline-flex items-center gap-1 font-mono ${
              isOverdue ? 'text-danger font-medium' : ''
            }`}
          >
            <Calendar className="w-3 h-3" />
            {format(dueDateObj, 'MMM d')}
            {isOverdue ? ' (Overdue)' : ''}
          </span>
        )}
      </div>
    </Card>
  );
}

export interface ClientCardProps {
  client: ClientDTO;
  projects: ProjectDTO[];
  onCopyUrl?: () => void;
  copied?: boolean;
}

export function ClientCard({
  client,
  projects,
  onCopyUrl,
  copied,
}: ClientCardProps) {
  return (
    <Card className="p-4 flex flex-col justify-between gap-3">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text-primary truncate">
            {client.company || client.name}
          </h3>
          <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-secondary border border-border text-text-secondary">
            {client.accessKey}
          </code>
        </div>
        <p className="text-xs text-text-secondary">
          {client.name}
          {client.email ? ` · ${client.email}` : ''}
        </p>
        {projects.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {projects.map((p) => (
              <Badge key={p.id} variant="secondary" size="xs">
                {p.name}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-3 border-t border-border-subtle">
        {onCopyUrl && (
          <Button
            variant="secondary"
            size="xs"
            className="flex-1"
            onClick={onCopyUrl}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-success" />
                <span>Copied URL</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Department Link</span>
              </>
            )}
          </Button>
        )}
        <a
          href={`/portal?key=${encodeURIComponent(client.accessKey)}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open department portal for ${client.company || client.name}`}
        >
          <Button variant="ghost" size="icon-sm">
            <ExternalLink className="w-3.5 h-3.5" />
          </Button>
        </a>
      </div>
    </Card>
  );
}

export interface RepositoryCardProps {
  project: ProjectDTO;
  syncMeta?: RepoSyncMeta;
  openTasksCount?: number;
  syncedIssuesCount?: number;
  onSync?: () => void;
  syncing?: boolean;
}

export function RepositoryCard({
  project,
  syncMeta,
  openTasksCount,
  syncedIssuesCount,
  onSync,
  syncing,
}: RepositoryCardProps) {
  return (
    <Card className="p-4 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-8 h-8 rounded-md bg-surface-secondary border border-border flex items-center justify-center shrink-0 text-text-secondary">
            <FolderGit2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[13px] font-mono font-semibold text-text-primary truncate">
                {project.githubRepo || 'Local Only'}
              </span>
              {syncMeta && (
                <Badge
                  variant={healthToneToBadgeVariant(syncMeta.tone)}
                  size="xs"
                >
                  {syncMeta.label}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
              <Link
                href={`/projects/${project.id}`}
                className="font-medium text-text-primary hover:text-primary truncate"
              >
                {project.name}
              </Link>
              {project.githubAccount && (
                <Badge variant="outline" size="xs">
                  @{project.githubAccount.username}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {syncMeta?.state === 'FAILED' && (
        <p className="text-[11px] text-danger bg-danger-soft border border-danger/20 rounded-md px-2.5 py-1.5 line-clamp-2">
          {syncMeta.detail}
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border-subtle text-[11px] text-text-secondary">
        <span className="truncate">
          {project.lastSyncedAt
            ? `Synced ${format(new Date(project.lastSyncedAt), 'MMM d, h:mm a')}`
            : 'Never synchronized'}
          {typeof openTasksCount === 'number' ? ` · ${openTasksCount} open` : ''}
          {typeof syncedIssuesCount === 'number'
            ? ` · ${syncedIssuesCount} issues`
            : ''}
        </span>

        {onSync && project.githubRepo && (
          <Button
            variant="secondary"
            size="xs"
            disabled={syncing}
            onClick={onSync}
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync'}</span>
          </Button>
        )}
      </div>
    </Card>
  );
}
