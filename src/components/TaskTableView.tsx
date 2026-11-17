'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { TaskDTO, KANBAN_COLUMNS } from '@/lib/types';
import { getInitials, isTaskOverdue } from '@/lib/workspace-helpers';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import {
  ArrowUpDown,
  Bug,
  Calendar,
  CheckSquare,
  ExternalLink,
  FileCode2,
  GitBranch,
  GitPullRequest,
  Building2,
  Send,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { format } from 'date-fns';

export type TaskGroupMode = 'NONE' | 'STATUS' | 'PROJECT' | 'PRIORITY';
type SortKey =
  | 'title'
  | 'project'
  | 'status'
  | 'priority'
  | 'assignee'
  | 'subtasks'
  | 'dueDate';
type SortDir = 'ascending' | 'descending';

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

const priorityOrder: Record<string, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const statusOrder: Record<string, number> = Object.fromEntries(
  KANBAN_COLUMNS.map((c, idx) => [c.id, idx])
);

export interface TaskTableViewProps {
  tasks: TaskDTO[];
  caption?: string;
  grouping?: TaskGroupMode;
  hideProjectColumn?: boolean;
  showGitHubColumn?: boolean;
  pushingTaskId?: string | null;
  onSelectTask: (task: TaskDTO) => void;
  onPushToGitHub?: (taskId: string) => Promise<void>;
}

function TypeIcon({ type }: { type: TaskDTO['type'] }) {
  switch (type) {
    case 'BUG':
      return <Bug className="w-3.5 h-3.5 text-danger shrink-0" aria-label="Bug" />;
    case 'FEATURE':
      return (
        <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" aria-label="Feature" />
      );
    case 'CHORE':
      return (
        <Wrench
          className="w-3.5 h-3.5 text-text-secondary shrink-0"
          aria-label="Chore"
        />
      );
    default:
      return (
        <FileCode2
          className="w-3.5 h-3.5 text-success shrink-0"
          aria-label="Task"
        />
      );
  }
}

export function TaskTableView({
  tasks,
  caption = 'Tasks and Engineering Issues',
  grouping = 'NONE',
  hideProjectColumn = false,
  showGitHubColumn = true,
  pushingTaskId = null,
  onSelectTask,
  onPushToGitHub,
}: TaskTableViewProps) {
  const [sortKey, setSortKey] = useState<SortKey>('dueDate');
  const [sortDir, setSortDir] = useState<SortDir>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const sortedTasks = useMemo(() => {
    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...tasks].sort((a, b) => {
      switch (sortKey) {
        case 'title':
          return factor * collator.compare(a.title, b.title);
        case 'project':
          return (
            factor *
            collator.compare(a.project?.name || '', b.project?.name || '')
          );
        case 'status':
          return (
            factor *
            ((statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99))
          );
        case 'priority':
          return (
            factor *
            ((priorityOrder[a.priority] ?? 99) -
              (priorityOrder[b.priority] ?? 99))
          );
        case 'assignee':
          return (
            factor *
            collator.compare(a.assignee || 'zzz', b.assignee || 'zzz')
          );
        case 'subtasks': {
          const aDone = a.subtasks.filter((s) => s.completed).length;
          const bDone = b.subtasks.filter((s) => s.completed).length;
          const aRatio = a.subtasks.length ? aDone / a.subtasks.length : -1;
          const bRatio = b.subtasks.length ? bDone / b.subtasks.length : -1;
          return factor * (aRatio - bRatio);
        }
        case 'dueDate':
        default: {
          const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
          const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
          if (aDue !== bDue) return factor * (aDue - bDue);
          return (
            (priorityOrder[a.priority] ?? 99) - (priorityOrder[b.priority] ?? 99)
          );
        }
      }
    });
  }, [tasks, sortKey, sortDir]);

  const groups = useMemo(() => {
    if (grouping === 'NONE') {
      return [{ id: 'all', label: null as string | null, items: sortedTasks }];
    }

    if (grouping === 'STATUS') {
      return KANBAN_COLUMNS.map((col) => ({
        id: col.id,
        label: col.title,
        items: sortedTasks.filter((t) => t.status === col.id),
      })).filter((g) => g.items.length > 0);
    }

    if (grouping === 'PRIORITY') {
      const levels = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];
      return levels
        .map((lvl) => ({
          id: lvl,
          label: `${lvl.charAt(0)}${lvl.slice(1).toLowerCase()} Priority`,
          items: sortedTasks.filter((t) => t.priority === lvl),
        }))
        .filter((g) => g.items.length > 0);
    }

    const byProj = new Map<string, { id: string; label: string; items: TaskDTO[] }>();
    for (const t of sortedTasks) {
      const pid = t.projectId;
      const pname = t.project?.name || 'Unassigned Project';
      const existing = byProj.get(pid);
      if (existing) {
        existing.items.push(t);
      } else {
        byProj.set(pid, { id: pid, label: pname, items: [t] });
      }
    }
    return Array.from(byProj.values());
  }, [grouping, sortedTasks]);

  const toggleSort = (nextKey: SortKey, label: string) => {
    const nextDir: SortDir =
      sortKey === nextKey && sortDir === 'ascending'
        ? 'descending'
        : 'ascending';
    setSortKey(nextKey);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Sorted by ${label}, ${nextDir}, ${sortedTasks.length} rows`
    );
  };

  const nowMs = Date.now();
  const colSpan =
    6 + (hideProjectColumn ? 0 : 1) + (showGitHubColumn ? 1 : 0);

  return (
    <Card className="overflow-hidden">
      <div role="status" aria-live="polite" className="sr-only">
        {sortAnnouncement}
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label={caption}
        className="overflow-x-auto"
      >
        <table className="w-full min-w-[780px] text-left border-collapse">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border bg-surface-secondary text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
              <th
                scope="col"
                aria-sort={sortKey === 'title' ? sortDir : undefined}
                className="p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('title', 'Task')}
                  className="w-full py-2.5 px-4 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span>Task &amp; Labels</span>
                  <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                </button>
              </th>
              {!hideProjectColumn && (
                <th
                  scope="col"
                  aria-sort={sortKey === 'project' ? sortDir : undefined}
                  className="p-0"
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('project', 'Project')}
                    className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <span>Project</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
              )}
              <th
                scope="col"
                aria-sort={sortKey === 'status' ? sortDir : undefined}
                className="p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('status', 'Status')}
                  className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span>Status</span>
                  <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortKey === 'priority' ? sortDir : undefined}
                className="p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('priority', 'Priority')}
                  className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span>Priority</span>
                  <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortKey === 'assignee' ? sortDir : undefined}
                className="p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('assignee', 'Assignee')}
                  className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span>Assignee</span>
                  <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                </button>
              </th>
              <th
                scope="col"
                aria-sort={sortKey === 'subtasks' ? sortDir : undefined}
                className="p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('subtasks', 'Subtasks')}
                  className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span>Subtasks</span>
                  <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                </button>
              </th>
              {showGitHubColumn && (
                <th scope="col" className="py-2.5 px-3">
                  GitHub Ref
                </th>
              )}
              <th
                scope="col"
                aria-sort={sortKey === 'dueDate' ? sortDir : undefined}
                className="p-0 text-right"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('dueDate', 'Due Date')}
                  className="w-full py-2.5 px-4 text-right inline-flex items-center justify-end gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span>Due Date</span>
                  <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-border-subtle text-[13px]">
            {groups.map((grp) => (
              <React.Fragment key={grp.id}>
                {grp.label && (
                  <tr className="bg-surface-secondary/70 border-y border-border">
                    <td
                      colSpan={colSpan}
                      className="py-2 px-4 text-xs font-semibold text-text-primary"
                    >
                      {grp.label}{' '}
                      <span className="font-mono text-text-muted font-normal">
                        ({grp.items.length})
                      </span>
                    </td>
                  </tr>
                )}
                {grp.items.map((task) => {
                  const doneSub = task.subtasks.filter(
                    (s) => s.completed
                  ).length;
                  const totalSub = task.subtasks.length;
                  const pct =
                    totalSub > 0 ? Math.round((doneSub / totalSub) * 100) : 0;
                  const overdue = isTaskOverdue(task, nowMs);

                  return (
                    <tr
                      key={task.id}
                      onClick={() => onSelectTask(task)}
                      className="hover:bg-surface-hover cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <TypeIcon type={task.type} />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTask(task);
                              }}
                              className={`text-left font-medium hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded ${
                                task.status === 'DONE'
                                  ? 'line-through text-text-muted'
                                  : 'text-text-primary'
                              }`}
                            >
                              {task.title}
                            </button>
                            {task.originTicket && (
                              <Badge variant="warning-light" size="xs">
                                <Building2 className="w-2.5 h-2.5" />
                                Dept Req #{task.originTicket.ticketNumber}
                              </Badge>
                            )}
                          </div>
                          {(task.labels.length > 0 || task.milestone) && (
                            <div className="flex items-center gap-1 flex-wrap pl-5">
                              {task.milestone && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-warning-soft text-warning border border-warning/20">
                                  ★ {task.milestone.title}
                                </span>
                              )}
                              {task.labels.slice(0, 3).map((lbl) => (
                                <span
                                  key={lbl}
                                  className="text-[10px] px-1.5 py-0.5 rounded bg-surface-secondary text-text-secondary border border-border"
                                >
                                  {lbl}
                                </span>
                              ))}
                              {task.labels.length > 3 && (
                                <span className="text-[10px] text-text-muted">
                                  +{task.labels.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>

                      {!hideProjectColumn && (
                        <td
                          className="py-2.5 px-3 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            href={`/projects/${task.projectId}`}
                            className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-primary"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  task.project?.color || '#4F46E5',
                              }}
                            />
                            <span className="truncate max-w-[140px]">
                              {task.project?.name || 'Project'}
                            </span>
                          </Link>
                        </td>
                      )}

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusBadge status={task.status} size="xs" />
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <PriorityIndicator priority={task.priority} compact />
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {task.assignee ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-text-primary">
                            <span className="w-5 h-5 rounded-full bg-primary-soft text-primary text-[10px] font-semibold flex items-center justify-center shrink-0">
                              {getInitials(task.assignee)}
                            </span>
                            <span className="truncate max-w-[110px]">
                              {task.assignee}
                            </span>
                          </span>
                        ) : (
                          <span className="text-xs text-text-muted">
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {totalSub > 0 ? (
                          <div className="inline-flex items-center gap-2 text-xs font-mono text-text-secondary">
                            <CheckSquare className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>
                              {doneSub}/{totalSub}
                            </span>
                            <span className="w-10 h-1.5 rounded-full bg-surface-secondary overflow-hidden border border-border-subtle hidden sm:inline-block">
                              <span
                                className="block h-full bg-primary"
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-text-muted">—</span>
                        )}
                      </td>

                      {showGitHubColumn && (
                        <td
                          className="py-2.5 px-3 whitespace-nowrap text-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {task.githubIssueNumber ? (
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={task.githubIssueUrl || '#'}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface-secondary border border-border text-text-primary hover:text-primary"
                              >
                                <GitBranch className="w-3 h-3 text-primary" />
                                #{task.githubIssueNumber}
                                <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                              </a>
                              {task.githubPrUrl && (
                                <a
                                  href={task.githubPrUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label="Pull Request"
                                  className="text-purple-600 dark:text-purple-400 hover:underline"
                                >
                                  <GitPullRequest className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          ) : onPushToGitHub && task.project?.githubRepo ? (
                            <Button
                              variant="ghost"
                              size="xs"
                              disabled={pushingTaskId === task.id}
                              onClick={() => onPushToGitHub(task.id)}
                            >
                              <Send className="w-3 h-3" />
                              <span>
                                {pushingTaskId === task.id ? 'Pushing' : 'Push'}
                              </span>
                            </Button>
                          ) : (
                            <span className="text-[11px] text-text-muted">
                              Local
                            </span>
                          )}
                        </td>
                      )}

                      <td className="py-2.5 px-4 whitespace-nowrap text-right text-xs font-mono">
                        {task.dueDate ? (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              overdue
                                ? 'text-danger font-semibold'
                                : 'text-text-secondary'
                            }`}
                          >
                            <Calendar className="w-3 h-3" aria-hidden="true" />
                            {format(new Date(task.dueDate), 'MMM d')}
                          </span>
                        ) : (
                          <span className="text-text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
