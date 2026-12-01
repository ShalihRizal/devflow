'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useWorkspace } from '@/context/WorkspaceContext';
import { KANBAN_COLUMNS } from '@/lib/types';
import {
  getProjectHealth,
  getRepoSyncMeta,
  healthToneToBadgeVariant,
  isMilestoneOverdue,
  isTaskOverdue,
} from '@/lib/workspace-helpers';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MetricCard } from '@/components/ui/cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SearchInput, Select } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/ui/feedback';

const TaskTableView = dynamic(
  () => import('@/components/TaskTableView').then((m) => m.TaskTableView),
  { loading: () => <LoadingState label="Loading project tasks..." /> }
);

const KanbanBoard = dynamic(
  () => import('@/components/KanbanBoard').then((m) => m.KanbanBoard),
  { loading: () => <LoadingState label="Loading project Kanban board..." /> }
);

const TimelineGanttView = dynamic(
  () =>
    import('@/components/TimelineGanttView').then((m) => m.TimelineGanttView),
  { loading: () => <LoadingState label="Loading project roadmap..." /> }
);
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  Flag,
  FolderKanban,
  GitBranch,
  History,
  KeyRound,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

type ProjectSection =
  | 'overview'
  | 'tasks'
  | 'roadmap'
  | 'development'
  | 'activity';

function ProjectWorkspaceContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawSection = searchParams.get('section') || 'overview';
  const activeSection: ProjectSection = (
    ['overview', 'tasks', 'roadmap', 'development', 'activity'].includes(
      rawSection
    )
      ? rawSection
      : 'overview'
  ) as ProjectSection;

  const {
    projects,
    tasks,
    tickets,
    loading,
    error,
    syncingProjectIds,
    syncErrors,
    refreshAll,
    syncProjectRepo,
    openCreateTaskModal,
    openEditProjectModal,
    setSelectedTask,
    moveTask,
    quickCreateTask,
    toggleSubtask,
    addSubtask,
    pushTaskToGitHub,
    shiftTaskDates,
  } = useWorkspace();

  const [taskQuery, setTaskQuery] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('ALL');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('ALL');
  const [pushingTaskId, setPushingTaskId] = useState<string | null>(null);
  const [visitedSections, setVisitedSections] = useState<Set<ProjectSection>>(
    () => new Set([activeSection])
  );

  // Evict cached section views if navigating between different project IDs
  useEffect(() => {
    setVisitedSections(new Set([activeSection]));
  }, [params.id]);

  useEffect(() => {
    setVisitedSections((prev) => {
      if (prev.has(activeSection)) return prev;
      const next = new Set(prev);
      next.add(activeSection);
      return next;
    });
  }, [activeSection]);

  const project = projects.find((p) => p.id === params.id) || null;
  const projectTasks = useMemo(
    () => (project ? tasks.filter((t) => t.projectId === project.id) : []),
    [project, tasks]
  );
  const projectTickets = useMemo(
    () => (project ? tickets.filter((tk) => tk.projectId === project.id) : []),
    [project, tickets]
  );

  const filteredProjectTasks = useMemo(() => {
    const q = taskQuery.trim().toLowerCase();
    return projectTasks.filter((t) => {
      if (taskStatusFilter !== 'ALL' && t.status !== taskStatusFilter) {
        return false;
      }
      if (taskPriorityFilter !== 'ALL' && t.priority !== taskPriorityFilter) {
        return false;
      }
      if (q) {
        const hit =
          t.title.toLowerCase().includes(q) ||
          (t.assignee || '').toLowerCase().includes(q) ||
          String(t.githubIssueNumber || '').includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [projectTasks, taskStatusFilter, taskPriorityFilter, taskQuery]);

  if (loading) return <LoadingState label="Loading project workspace..." />;
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  if (!project) {
    return (
      <div className="space-y-4">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Projects</span>
        </Link>
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="Project not found"
          action={
            <Link href="/projects">
              <Button variant="primary" size="sm">
                Return to Projects
              </Button>
            </Link>
          }
        />
      </div>
    );
  }

  const nowMs = Date.now();
  const health = getProjectHealth(project, tasks, nowMs);
  const syncMeta = getRepoSyncMeta(project, {
    syncing: Boolean(syncingProjectIds[project.id]),
    error: syncErrors[project.id] || null,
  });
  const milestones = project.milestones || [];
  const upcomingDeadlines = [...projectTasks]
    .filter((t) => t.status !== 'DONE' && t.dueDate)
    .sort(
      (a, b) =>
        new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime()
    )
    .slice(0, 5);
  const syncedIssuesCount = projectTasks.filter((t) =>
    Boolean(t.githubIssueNumber)
  ).length;

  type ProjectActivityEntry = {
    id: string;
    kind: string;
    title: string;
    detail: string;
    timestamp: string;
    status?: string;
    onOpen?: () => void;
    href?: string;
  };

  const activityEntries: ProjectActivityEntry[] = [
    ...projectTasks.map((t) => ({
      id: `task-${t.id}`,
      kind: t.type === 'BUG' ? 'Bug' : 'Task',
      title: t.title,
      detail: t.assignee ? `Assigned to ${t.assignee}` : 'Unassigned',
      timestamp: t.updatedAt,
      status: t.status,
      onOpen: () => setSelectedTask(t),
    })),
    ...projectTickets.map((tk) => ({
      id: `ticket-${tk.id}`,
      kind: 'Dept Request',
      title: `#${tk.ticketNumber} ${tk.title}`,
      detail: tk.client?.company || tk.client?.name || 'Internal Dept',
      timestamp: tk.updatedAt,
      status: tk.status,
      href: '/clients?tab=requests',
    })),
    ...(project.lastSyncedAt
      ? [
          {
            id: `sync-${project.id}`,
            kind: 'GitHub Sync',
            title: `Repository synced (${project.githubRepo || project.name})`,
            detail: project.githubAccount
              ? `Via @${project.githubAccount.username}`
              : 'Synced locally',
            timestamp: project.lastSyncedAt,
          },
        ]
      : []),
  ].sort(
    (a, b) =>
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const setSection = (sec: ProjectSection) => {
    router.replace(
      `/projects/${encodeURIComponent(project.id)}?section=${sec}`,
      { scroll: false }
    );
  };

  const sections: {
    id: ProjectSection;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Overview', icon: FolderKanban },
    {
      id: 'tasks',
      label: 'Tasks',
      count: projectTasks.length,
      icon: CheckSquare,
    },
    {
      id: 'roadmap',
      label: 'Roadmap',
      count: milestones.length,
      icon: Calendar,
    },
    {
      id: 'development',
      label: 'Development',
      count: syncedIssuesCount,
      icon: GitBranch,
    },
    {
      id: 'activity',
      label: 'Activity',
      count: activityEntries.length,
      icon: History,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Breadcrumb & Project Header */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Projects</span>
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-text-primary truncate">
            {project.name}
          </span>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4 p-4 rounded-lg bg-surface border border-border">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: project.color }}
                aria-hidden="true"
              />
              <h1 className="text-lg font-semibold text-text-primary tracking-tight">
                {project.name}
              </h1>
              <Badge
                variant={healthToneToBadgeVariant(health.statusTone)}
                size="xs"
              >
                {health.statusLabel}
              </Badge>
              <span className="text-xs text-text-muted">
                · {health.statusReason}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-text-secondary">
              {project.client && (
                <Badge variant="outline" size="xs">
                  <Building2 className="w-3 h-3" aria-hidden="true" />
                  <span>
                    {project.client.company || project.client.name}
                  </span>
                </Badge>
              )}

              {project.githubRepo ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded bg-surface-secondary border border-border text-text-primary">
                  <GitBranch className="w-3 h-3 text-primary" />
                  {project.githubRepo}
                </span>
              ) : (
                <span className="text-[11px] text-text-muted">Local only</span>
              )}

              {project.githubAccount && (
                <Badge variant="primary-light" size="xs">
                  <KeyRound className="w-3 h-3" />@{project.githubAccount.username}
                </Badge>
              )}

              <Badge
                variant={healthToneToBadgeVariant(syncMeta.tone)}
                size="xs"
              >
                {syncMeta.label}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {project.githubRepo && (
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(syncingProjectIds[project.id])}
                onClick={() => syncProjectRepo(project.id)}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    syncingProjectIds[project.id] ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {syncingProjectIds[project.id] ? 'Syncing...' : 'Sync GitHub'}
                </span>
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openEditProjectModal(project)}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Project</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openCreateTaskModal(project.id)}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Task</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Contextual Project Section Tabs */}
      <div className="border-b border-border overflow-x-auto">
        <div
          role="tablist"
          aria-label="Project sections"
          className="flex items-center gap-1 min-w-max"
        >
          {sections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSection(sec.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  active
                    ? 'text-primary after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{sec.label}</span>
                {typeof sec.count === 'number' && (
                  <span className="font-mono text-[11px] px-1.5 rounded bg-surface-secondary border border-border text-text-muted">
                    {sec.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Content (Retains visited fixed tabs in memory via content-visibility: hidden) */}
      <div className="spa-view-host">
        {visitedSections.has('overview') && (
          <div
            aria-hidden={activeSection !== 'overview'}
            inert={activeSection !== 'overview'}
            className={`spa-view ${
              activeSection !== 'overview' ? 'inactive' : ''
            }`}
          >
            <div className="space-y-5">
          {/* Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <MetricCard
              label="Task Completion"
              value={`${health.completionPct}%`}
              helper={`${health.completedTasks}/${health.totalTasks} tasks`}
              icon={<CheckCircle2 className="w-4 h-4" />}
              accentClass="text-success"
              onClick={() => setSection('tasks')}
            />
            <MetricCard
              label="Open Work & Bugs"
              value={health.openTasks}
              helper={`${health.inProgressTasks} in flight · ${health.openBugs} open bugs`}
              icon={<Layers className="w-4 h-4" />}
              accentClass="text-primary"
              onClick={() => setSection('development')}
            />
            <MetricCard
              label="Deadline Status"
              value={health.overdueTasks}
              helper={health.overdueTasks > 0 ? 'Overdue' : 'On track'}
              icon={<Clock className="w-4 h-4" />}
              accentClass={
                health.overdueTasks > 0 ? 'text-danger' : 'text-info'
              }
              onClick={() => setSection('tasks')}
            />
            <MetricCard
              label="Milestones"
              value={`${health.milestonesCompleted}/${health.milestonesTotal}`}
              helper={
                health.nextMilestone
                  ? `Next: ${health.nextMilestone.title}`
                  : 'None scheduled'
              }
              icon={<Flag className="w-4 h-4" />}
              accentClass="text-warning"
              onClick={() => setSection('roadmap')}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column (7 cols) */}
            <div className="lg:col-span-7 space-y-5">
              {/* Description & Scope */}
              <Card>
                <CardHeader className="border-b border-border-subtle py-3">
                  <CardTitle>Objectives &amp; Scope</CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-3">
                  {project.description ? (
                    <p className="text-[13px] text-text-primary leading-relaxed">
                      {project.description}
                    </p>
                  ) : (
                    <p className="text-xs text-text-muted">No description</p>
                  )}
                  {project.client && (
                    <div className="flex items-center gap-2 text-xs text-text-secondary">
                      <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>
                        Department:{' '}
                        <strong className="font-medium text-text-primary">
                          {project.client.company || project.client.name}
                        </strong>
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Milestone Progress */}
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border-subtle py-3">
                  <CardTitle>Milestone Progress</CardTitle>
                  <button
                    type="button"
                    onClick={() => setSection('roadmap')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Open Roadmap →
                  </button>
                </CardHeader>
                <CardContent className="pt-4">
                  {milestones.length === 0 ? (
                    <p className="text-xs text-text-muted py-2">
                      No milestones
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {milestones.map((ms) => {
                        const msTasks = projectTasks.filter(
                          (t) => t.milestoneId === ms.id
                        );
                        const msDone = msTasks.filter(
                          (t) => t.status === 'DONE'
                        ).length;
                        const pct =
                          msTasks.length > 0
                            ? Math.round((msDone / msTasks.length) * 100)
                            : 0;
                        const overdue = isMilestoneOverdue(ms, nowMs);

                        return (
                          <div
                            key={ms.id}
                            className="p-3 rounded-lg bg-surface-secondary border border-border-subtle space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <Flag
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    ms.status === 'COMPLETED'
                                      ? 'text-success'
                                      : overdue
                                      ? 'text-danger'
                                      : 'text-warning'
                                  }`}
                                />
                                <span className="text-xs font-semibold text-text-primary truncate">
                                  {ms.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-xs">
                                <Badge
                                  variant={
                                    ms.status === 'COMPLETED'
                                      ? 'success-light'
                                      : overdue
                                      ? 'destructive-light'
                                      : 'outline'
                                  }
                                  size="xs"
                                >
                                  {ms.status}
                                </Badge>
                                {ms.dueDate && (
                                  <span
                                    className={`font-mono text-[11px] ${
                                      overdue
                                        ? 'text-danger font-medium'
                                        : 'text-text-secondary'
                                    }`}
                                  >
                                    {format(new Date(ms.dueDate), 'MMM d, yyyy')}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-text-secondary">
                              <span>
                                {msTasks.length > 0
                                  ? `${msDone}/${msTasks.length} linked tasks done`
                                  : 'No tasks explicitly linked to this milestone'}
                              </span>
                              {msTasks.length > 0 && (
                                <span className="font-mono">{pct}%</span>
                              )}
                            </div>
                            {msTasks.length > 0 && (
                              <div className="w-full h-1.5 rounded-full bg-surface border border-border-subtle overflow-hidden">
                                <div
                                  className="h-full bg-primary"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Upcoming Deadlines */}
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border-subtle py-3">
                  <CardTitle>Upcoming Task Deadlines</CardTitle>
                  <button
                    type="button"
                    onClick={() => setSection('tasks')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    All Project Tasks →
                  </button>
                </CardHeader>
                <CardContent className="pt-3 divide-y divide-border-subtle">
                  {upcomingDeadlines.length === 0 ? (
                    <p className="text-xs text-text-muted py-3">
                      No upcoming deadlines
                    </p>
                  ) : (
                    upcomingDeadlines.map((t) => {
                      const overdue = isTaskOverdue(t, nowMs);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTask(t)}
                          className="w-full py-2.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:bg-surface-secondary/60 -mx-2 px-2 rounded-md transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-text-primary truncate">
                              {t.title}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <StatusBadge status={t.status} size="xs" />
                              <PriorityIndicator
                                priority={t.priority}
                                compact
                              />
                            </div>
                          </div>
                          <span
                            className={`text-xs font-mono shrink-0 ${
                              overdue
                                ? 'text-danger font-semibold'
                                : 'text-text-secondary'
                            }`}
                          >
                            {format(new Date(t.dueDate!), 'MMM d')}
                          </span>
                        </button>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Column (5 cols) */}
            <div className="lg:col-span-5 space-y-5">
              {/* Linked Repository & Sync Status */}
              <Card>
                <CardHeader className="border-b border-border-subtle py-3">
                  <CardTitle>Linked GitHub Repository</CardTitle>
                </CardHeader>
                <CardContent className="pt-4 space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-surface-secondary border border-border-subtle space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-secondary">Repository</span>
                      <span className="font-mono font-medium text-text-primary">
                        {project.githubRepo || 'Not configured'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-secondary">
                        Routed PAT Account
                      </span>
                      <span className="font-medium text-text-primary">
                        {project.githubAccount
                          ? `${project.githubAccount.label} (@${project.githubAccount.username})`
                          : 'Unassigned'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-secondary">Sync State</span>
                      <Badge
                        variant={healthToneToBadgeVariant(syncMeta.tone)}
                        size="xs"
                      >
                        {syncMeta.label}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-secondary">
                        Linked Issues
                      </span>
                      <span className="font-mono text-text-primary">
                        {syncedIssuesCount} of {projectTasks.length} tasks
                      </span>
                    </div>
                    {(project.githubRepo || syncMeta.state === 'FAILED') && (
                      <p className="text-[11px] text-text-muted pt-1 border-t border-border-subtle">
                        {syncMeta.detail}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {project.githubRepo && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        disabled={Boolean(syncingProjectIds[project.id])}
                        onClick={() => syncProjectRepo(project.id)}
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            syncingProjectIds[project.id] ? 'animate-spin' : ''
                          }`}
                        />
                        <span>Sync Repository</span>
                      </Button>
                    )}
                    <Link href="/development?tab=repositories">
                      <Button variant="ghost" size="sm">
                        Routing Settings
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>

              {/* Recent Project Activity */}
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border-subtle py-3">
                  <CardTitle>Recent Project Activity</CardTitle>
                  <button
                    type="button"
                    onClick={() => setSection('activity')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Full Log →
                  </button>
                </CardHeader>
                <CardContent className="pt-3 divide-y divide-border-subtle">
                  {activityEntries.length === 0 ? (
                    <p className="text-xs text-text-muted py-3 text-center">
                      No activity yet
                    </p>
                  ) : (
                    activityEntries.slice(0, 5).map((entry) => (
                      <div
                        key={entry.id}
                        className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          {entry.onOpen ? (
                            <button
                              type="button"
                              onClick={entry.onOpen}
                              className="text-xs font-medium text-text-primary hover:text-primary text-left line-clamp-1"
                            >
                              {entry.title}
                            </button>
                          ) : entry.href ? (
                            <Link
                              href={entry.href}
                              className="text-xs font-medium text-text-primary hover:text-primary line-clamp-1"
                            >
                              {entry.title}
                            </Link>
                          ) : (
                            <p className="text-xs font-medium text-text-primary line-clamp-1">
                              {entry.title}
                            </p>
                          )}
                          <p className="text-[11px] text-text-secondary truncate">
                            {entry.kind} · {entry.detail}
                          </p>
                        </div>
                        <span className="text-[11px] text-text-muted shrink-0">
                          {formatDistanceToNow(new Date(entry.timestamp), {
                            addSuffix: true,
                          })}
                        </span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
          </div>
          </div>
        )}

        {visitedSections.has('tasks') && (
          <div
            aria-hidden={activeSection !== 'tasks'}
            inert={activeSection !== 'tasks'}
            className={`spa-view ${activeSection !== 'tasks' ? 'inactive' : ''}`}
          >
            <div className="space-y-4">
          <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
            <SearchInput
              value={taskQuery}
              onChange={(e) => setTaskQuery(e.target.value)}
              onClear={() => setTaskQuery('')}
              placeholder="Search project tasks or #issue..."
              className="w-full sm:w-64"
            />
            <Select
              aria-label="Filter project tasks by status"
              selectSize="sm"
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Statuses</option>
              {KANBAN_COLUMNS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter project tasks by priority"
              selectSize="sm"
              value={taskPriorityFilter}
              onChange={(e) => setTaskPriorityFilter(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>
          </search>

          {filteredProjectTasks.length === 0 ? (
            <EmptyState
              icon={<CheckSquare className="w-5 h-5" />}
              title="No matching tasks"
              action={
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openCreateTaskModal(project.id)}
                >
                  New Task in Project
                </Button>
              }
            />
          ) : (
            <TaskTableView
              tasks={filteredProjectTasks}
              caption={`${project.name} Tasks`}
              hideProjectColumn
              pushingTaskId={pushingTaskId}
              onSelectTask={(t) => setSelectedTask(t)}
              onPushToGitHub={async (taskId) => {
                setPushingTaskId(taskId);
                try {
                  await pushTaskToGitHub(taskId);
                } finally {
                  setPushingTaskId(null);
                }
              }}
            />
          )}
          </div>
          </div>
        )}

        {visitedSections.has('roadmap') && (
          <div
            aria-hidden={activeSection !== 'roadmap'}
            inert={activeSection !== 'roadmap'}
            className={`spa-view ${
              activeSection !== 'roadmap' ? 'inactive' : ''
            }`}
          >
            <TimelineGanttView
              tasks={projectTasks}
              projects={[project]}
              defaultProjectId={project.id}
              onSelectTask={(t) => setSelectedTask(t)}
              onShiftTaskDates={shiftTaskDates}
              onMilestoneCreated={refreshAll}
            />
          </div>
        )}

        {visitedSections.has('development') && (
          <div
            aria-hidden={activeSection !== 'development'}
            inert={activeSection !== 'development'}
            className={`spa-view ${
              activeSection !== 'development' ? 'inactive' : ''
            }`}
          >
            <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-surface border border-border text-xs text-text-secondary">
            <div>
              <span className="font-mono text-text-primary">
                {project.githubRepo || 'Local'}
              </span>{' '}
              · {syncedIssuesCount}/{projectTasks.length} synced
            </div>
            <Link
              href={`/development?tab=bugs&project=${encodeURIComponent(
                project.id
              )}`}
              className="text-primary font-medium hover:underline"
            >
              Open Issues Table →
            </Link>
          </div>

          <KanbanBoard
            tasks={projectTasks}
            projects={[project]}
            swimlane="NONE"
            defaultProjectId={project.id}
            onTaskMove={moveTask}
            onSelectTask={(t) => setSelectedTask(t)}
            onQuickCreateTask={quickCreateTask}
            onSubtaskToggled={toggleSubtask}
            onSubtaskAdded={addSubtask}
          />
          </div>
          </div>
        )}

        {visitedSections.has('activity') && (
          <div
            aria-hidden={activeSection !== 'activity'}
            inert={activeSection !== 'activity'}
            className={`spa-view ${
              activeSection !== 'activity' ? 'inactive' : ''
            }`}
          >
            <Card>
          <CardHeader className="border-b border-border-subtle py-3.5">
            <CardTitle>Project Activity</CardTitle>
          </CardHeader>
          <CardContent className="pt-3 divide-y divide-border-subtle">
            {activityEntries.length === 0 ? (
              <p className="text-xs text-text-muted py-6 text-center">
                No activity yet
              </p>
            ) : (
              activityEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" size="xs">
                        {entry.kind}
                      </Badge>
                      {entry.status && (
                        <StatusBadge status={entry.status} size="xs" />
                      )}
                      {entry.onOpen ? (
                        <button
                          type="button"
                          onClick={entry.onOpen}
                          className="text-xs font-medium text-text-primary hover:text-primary text-left"
                        >
                          {entry.title}
                        </button>
                      ) : entry.href ? (
                        <Link
                          href={entry.href}
                          className="text-xs font-medium text-text-primary hover:text-primary"
                        >
                          {entry.title}
                        </Link>
                      ) : (
                        <span className="text-xs font-medium text-text-primary">
                          {entry.title}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-text-secondary pl-1">
                      {entry.detail}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-text-muted shrink-0">
                    {format(new Date(entry.timestamp), 'MMM d, yyyy · h:mm a')}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        </div>
      )}
      </div>
    </div>
  );
}

export default function ProjectDetailPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading project workspace..." />}>
      <ProjectWorkspaceContent />
    </Suspense>
  );
}
