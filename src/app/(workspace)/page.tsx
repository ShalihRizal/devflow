'use client';

import React from 'react';
import Link from 'next/link';
import { useWorkspace } from '@/context/WorkspaceContext';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { MetricCard, TaskCard } from '@/components/ui/cards';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import { Button } from '@/components/ui/button';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/ui/feedback';
import {
  FolderKanban,
  CheckSquare,
  Inbox,
  KeyRound,
  GitBranch,
  RefreshCw,
  Plus,
  ArrowRight,
  ExternalLink,
  Clock,
  Info,
  CalendarRange,
  Building2,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

export default function OverviewPage() {
  const {
    tasks,
    projects,
    accounts,
    clients,
    tickets,
    loading,
    error,
    syncingAll,
    lastSyncedAt,
    refreshAll,
    syncAllRepos,
    openCreateTaskModal,
    openCreateProjectModal,
    openCreateRequestModal,
    setSelectedTask,
  } = useWorkspace();

  if (loading) {
    return <LoadingState label="Loading workspace overview..." />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={refreshAll} />;
  }

  const nowMs = Date.now();
  const openTasks = tasks.filter((t) => t.status !== 'DONE');
  const activeBugs = openTasks.filter((t) => t.type === 'BUG');
  const overdueTasks = openTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate).getTime() < nowMs
  );
  const inProgressTasks = openTasks.filter(
    (t) => t.status === 'IN_PROGRESS' || t.status === 'CODE_REVIEW'
  );
  const syncedTasksCount = tasks.filter((t) =>
    Boolean(t.githubIssueNumber)
  ).length;

  const pendingTickets = tickets.filter(
    (tk) =>
      tk.status === 'OPEN' ||
      tk.status === 'NEEDS_INFO' ||
      tk.status === 'IN_REVIEW'
  );
  const urgentTicketsCount = pendingTickets.filter(
    (tk) => tk.severity === 'HIGH' || tk.severity === 'BLOCKER'
  ).length;
  const linkedRepos = projects.filter((p) => Boolean(p.githubRepo));

  // My Tasks sorted by priority, overdue status, then soonest due date
  const priorityRank: Record<string, number> = {
    URGENT: 0,
    HIGH: 1,
    MEDIUM: 2,
    LOW: 3,
  };
  const prioritizedTasks = [...openTasks]
    .sort((a, b) => {
      const pDiff =
        (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9);
      if (pDiff !== 0) return pDiff;
      const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
      const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
      if (aDue !== bDue) return aDue - bDue;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    })
    .slice(0, 6);

  // Department Requests sorted by triage priority (OPEN / NEEDS_INFO / IN_REVIEW first, then newest)
  const ticketStageRank: Record<string, number> = {
    OPEN: 0,
    NEEDS_INFO: 1,
    IN_REVIEW: 2,
    IN_PROGRESS: 3,
    READY_FOR_QA: 4,
    RESOLVED: 5,
    REJECTED: 6,
    CLOSED: 7,
  };
  const prioritizedTickets = [...tickets]
    .sort((a, b) => {
      const sDiff =
        (ticketStageRank[a.status] ?? 9) - (ticketStageRank[b.status] ?? 9);
      if (sDiff !== 0) return sDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .slice(0, 4);

  // Upcoming Milestones directly from existing Project.milestones data
  const upcomingMilestones = projects
    .flatMap((p) =>
      (p.milestones || []).map((m) => ({
        ...m,
        projectName: p.name,
        projectColor: p.color,
      }))
    )
    .filter((m) => m.status !== 'COMPLETED')
    .sort((a, b) => {
      const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
      const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
      return aTime - bTime;
    })
    .slice(0, 4);

  // Recent Activity strictly derived from existing record timestamps
  type ActivityItem = {
    id: string;
    kind: string;
    title: string;
    context: string;
    status: string;
    timestamp: string;
    onOpen?: () => void;
    href?: string;
  };

  const recentActivity: ActivityItem[] = [
    ...tasks.map(
      (t): ActivityItem => ({
        id: `task-${t.id}`,
        kind: t.type === 'BUG' ? 'Bug' : 'Task',
        title: t.title,
        context: t.project?.name || 'Engineering',
        status: t.status,
        timestamp: t.updatedAt,
        onOpen: () => setSelectedTask(t),
      })
    ),
    ...tickets.map(
      (tk): ActivityItem => ({
        id: `ticket-${tk.id}`,
        kind: 'Dept Request',
        title: `#${tk.ticketNumber} ${tk.title}`,
        context: tk.client?.company || tk.client?.name || 'Internal Dept',
        status: tk.status,
        timestamp: tk.updatedAt,
        href: '/clients?tab=requests',
      })
    ),
  ]
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Workspace Overview Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h1 className="text-lg font-semibold text-text-primary tracking-tight">
            Workspace Overview
          </h1>
          <p className="text-[13px] text-text-secondary">
            Engineering command center on Dell PowerEdge R750 · managing{' '}
            {projects.length} projects, {accounts.length} GitHub accounts, and
            internal requests across {clients.length} company departments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={syncingAll}
            onClick={syncAllRepos}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`}
            />
            <span>{syncingAll ? 'Syncing...' : 'Sync GitHub'}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={openCreateProjectModal}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Project</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={openCreateRequestModal}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>New Request</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => openCreateTaskModal()}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task</span>
          </Button>
        </div>
      </div>

      {/* Subtle Development / Sample Data Indicator */}
      <div className="px-3.5 py-2.5 rounded-lg bg-surface border border-border flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <Info
            className="w-4 h-4 text-info shrink-0 mt-0.5 sm:mt-0"
            aria-hidden="true"
          />
          <span>
            <strong className="font-medium text-text-primary">
              Local Development Workspace
            </strong>{' '}
            — Counts reflect your local PowerEdge SQLite database (including
            sample seed records), not verified production telemetry. Internal
            departments use the Department Request Portal; external clients
            remain on WhatsApp.
          </span>
        </div>
        <span className="text-[11px] font-mono text-text-muted shrink-0">
          {linkedRepos.length} linked repos · {syncedTasksCount} GitHub issues
        </span>
      </div>

      {/* Operational Metrics (4 Clickable Cards) */}
      <section
        aria-label="Operational metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <MetricCard
          label="Active Projects"
          value={projects.length}
          helper={`${linkedRepos.length} connected to GitHub`}
          icon={<FolderKanban className="w-4 h-4" />}
          accentClass="text-primary"
          href="/projects"
        />
        <MetricCard
          label="Open Tasks"
          value={openTasks.length}
          helper={`${activeBugs.length} open bugs · ${overdueTasks.length} overdue`}
          icon={<CheckSquare className="w-4 h-4" />}
          accentClass={overdueTasks.length > 0 ? 'text-danger' : 'text-info'}
          href="/tasks"
        />
        <MetricCard
          label="Pending Department Requests"
          value={pendingTickets.length}
          helper={`${urgentTicketsCount} high/blocker · ${tickets.length} total`}
          icon={<Inbox className="w-4 h-4" />}
          accentClass="text-warning"
          href="/clients?tab=requests"
        />
        <MetricCard
          label="Connected GitHub Accounts"
          value={accounts.length}
          helper={
            lastSyncedAt
              ? `Synced ${formatDistanceToNow(new Date(lastSyncedAt), {
                  addSuffix: true,
                })}`
              : `${linkedRepos.length} routed repositories`
          }
          icon={<KeyRound className="w-4 h-4" />}
          accentClass="text-success"
          href="/development?tab=accounts"
        />
      </section>

      {/* Responsive Two-Column Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Primary Column (7 cols on lg+) */}
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* My Tasks */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-border-subtle py-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>My Tasks</CardTitle>
                  <Badge variant="outline" size="xs">
                    {openTasks.length} open
                  </Badge>
                </div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Prioritized active work · {inProgressTasks.length} in flight
                  {overdueTasks.length > 0
                    ? ` · ${overdueTasks.length} overdue`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Link
                  href="/tasks"
                  className="text-xs font-medium text-text-secondary hover:text-text-primary inline-flex items-center gap-1"
                >
                  <span>All tasks</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
                <Link
                  href="/development?tab=kanban"
                  className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                >
                  <span>Kanban board</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {prioritizedTasks.length === 0 ? (
                <EmptyState
                  title="No open tasks"
                  description="All engineering tasks are complete or none have been created yet."
                  action={
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => openCreateTaskModal()}
                    >
                      Create Task
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  {prioritizedTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onClick={() => setSelectedTask(task)}
                    />
                  ))}
                  {openTasks.length > prioritizedTasks.length && (
                    <div className="pt-1 flex justify-end">
                      <Link
                        href="/tasks"
                        className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <span>
                          View all {openTasks.length} open tasks in list
                        </span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Project Health & Progress */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border-subtle py-3.5">
              <div>
                <CardTitle>Project Health &amp; Progress</CardTitle>
                <p className="text-xs text-text-secondary mt-0.5">
                  Completion across internal engineering and tracked client
                  projects
                </p>
              </div>
              <Link
                href="/projects"
                className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>All projects</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {projects.length === 0 ? (
                <EmptyState
                  title="No projects configured"
                  description="Create a project and optionally connect a GitHub repository."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={openCreateProjectModal}
                    >
                      Add Project
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {projects.slice(0, 6).map((proj) => {
                    const pTasks = tasks.filter((t) => t.projectId === proj.id);
                    const pDone = pTasks.filter(
                      (t) => t.status === 'DONE'
                    ).length;
                    const pBugs = pTasks.filter(
                      (t) => t.type === 'BUG' && t.status !== 'DONE'
                    ).length;
                    const pOverdue = pTasks.filter(
                      (t) =>
                        t.status !== 'DONE' &&
                        t.dueDate &&
                        new Date(t.dueDate).getTime() < nowMs
                    ).length;
                    const pct =
                      pTasks.length > 0
                        ? Math.round((pDone / pTasks.length) * 100)
                        : 0;

                    return (
                      <div
                        key={proj.id}
                        className="p-3 rounded-lg bg-surface-secondary border border-border-subtle space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: proj.color }}
                              aria-hidden="true"
                            />
                            <Link
                              href={`/projects/${proj.id}`}
                              className="text-[13px] font-medium text-text-primary hover:text-primary truncate"
                            >
                              {proj.name}
                            </Link>
                            {proj.client && (
                              <Badge variant="outline" size="xs">
                                <Building2 className="w-2.5 h-2.5" />
                                {proj.client.company || proj.client.name}
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs font-mono text-text-secondary shrink-0">
                            {pOverdue > 0 && (
                              <span className="text-[11px] font-sans font-medium text-danger">
                                {pOverdue} overdue
                              </span>
                            )}
                            {pBugs > 0 && (
                              <span className="text-[11px] font-sans text-warning">
                                {pBugs} {pBugs === 1 ? 'bug' : 'bugs'}
                              </span>
                            )}
                            <span>
                              {pDone}/{pTasks.length} ({pct}%)
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-surface border border-border-subtle overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        {proj.githubRepo && (
                          <p className="text-[11px] font-mono text-text-muted flex items-center gap-1 truncate">
                            <GitBranch
                              className="w-3 h-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{proj.githubRepo}</span>
                            {proj.githubAccount && (
                              <span>· @{proj.githubAccount.username}</span>
                            )}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Upcoming Milestones */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border-subtle py-3.5">
              <div>
                <CardTitle>Upcoming Milestones</CardTitle>
                <p className="text-xs text-text-secondary mt-0.5">
                  Delivery checkpoints across active engineering roadmaps
                </p>
              </div>
              <Link
                href="/roadmap"
                className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>Roadmap</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {upcomingMilestones.length === 0 ? (
                <div className="py-4 text-center space-y-2">
                  <p className="text-xs text-text-secondary">
                    No active milestones scheduled yet.
                  </p>
                  <Link
                    href="/roadmap"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span>Schedule milestones in Roadmap →</span>
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {upcomingMilestones.map((ms) => {
                    const isOverdue =
                      ms.dueDate && new Date(ms.dueDate).getTime() < nowMs;
                    return (
                      <Link
                        key={ms.id}
                        href="/roadmap"
                        className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 hover:bg-surface-secondary/60 -mx-2 px-2 rounded-md transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: ms.projectColor }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-text-primary truncate">
                              {ms.title}
                            </p>
                            <p className="text-[11px] text-text-secondary truncate">
                              {ms.projectName}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge
                            variant={
                              ms.status === 'IN_PROGRESS'
                                ? 'primary-light'
                                : 'outline'
                            }
                            size="xs"
                          >
                            {ms.status === 'IN_PROGRESS'
                              ? 'In Progress'
                              : ms.status}
                          </Badge>
                          {ms.dueDate && (
                            <span
                              className={`text-[11px] font-mono ${
                                isOverdue
                                  ? 'text-danger font-medium'
                                  : 'text-text-secondary'
                              }`}
                            >
                              {new Date(ms.dueDate).toLocaleDateString(
                                undefined,
                                {
                                  month: 'short',
                                  day: 'numeric',
                                }
                              )}
                            </span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Secondary Column (5 cols on lg+) */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          {/* Incoming Department Requests */}
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-border-subtle py-3.5">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle>Incoming Department Requests</CardTitle>
                  {pendingTickets.length > 0 && (
                    <Badge variant="warning-light" size="xs">
                      {pendingTickets.length} pending
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-text-secondary mt-0.5">
                  Internal department submissions awaiting triage or delivery
                </p>
              </div>
              <Link
                href="/clients?tab=requests"
                className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <span>Request Triage</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </CardHeader>
            <CardContent className="pt-3 divide-y divide-border-subtle">
              {prioritizedTickets.length === 0 ? (
                <div className="py-5 text-center space-y-2">
                  <p className="text-xs text-text-secondary">
                    No department requests submitted yet.
                  </p>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={openCreateRequestModal}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Log Department Request</span>
                  </Button>
                </div>
              ) : (
                prioritizedTickets.map((tk) => (
                  <Link
                    key={tk.id}
                    href={`/clients?tab=requests&ticket=${encodeURIComponent(tk.id)}`}
                    className="block py-2.5 first:pt-1 last:pb-1 hover:bg-surface-secondary/60 -mx-2 px-2 rounded-md transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-primary font-medium truncate">
                        Req #{tk.ticketNumber} ·{' '}
                        {tk.client?.company ||
                          tk.client?.name ||
                          'Internal Dept'}
                      </span>
                      <PriorityIndicator priority={tk.severity} compact />
                    </div>
                    <p className="text-xs font-medium text-text-primary mt-1 line-clamp-1">
                      {tk.title}
                    </p>
                    {tk.description && (
                      <p className="text-[11px] text-text-secondary mt-0.5 line-clamp-1">
                        {tk.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2 mt-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <StatusBadge status={tk.status} size="xs" />
                        {tk.project?.name && (
                          <span className="text-[11px] text-text-muted truncate">
                            · {tk.project.name}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-text-muted shrink-0">
                        {formatDistanceToNow(new Date(tk.createdAt), {
                          addSuffix: true,
                        })}
                      </span>
                    </div>
                  </Link>
                ))
              )}
              <div className="pt-3 mt-1 flex flex-wrap items-center justify-between gap-2">
                <Link
                  href="/portal"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary"
                >
                  <span>Open Department Request Portal</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
                <button
                  type="button"
                  onClick={openCreateRequestModal}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  + Log Request
                </button>
              </div>
            </CardContent>
          </Card>

          {/* GitHub Synchronization Status */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border-subtle py-3.5">
              <div>
                <CardTitle>GitHub Synchronization Status</CardTitle>
                <p className="text-xs text-text-secondary mt-0.5">
                  {syncedTasksCount} issues synced across {linkedRepos.length}{' '}
                  linked repos
                </p>
              </div>
              <Link
                href="/development?tab=accounts"
                className="text-xs font-medium text-primary hover:underline shrink-0"
              >
                Manage PATs
              </Link>
            </CardHeader>
            <CardContent className="pt-3 space-y-2.5">
              {accounts.length === 0 ? (
                <p className="text-xs text-text-secondary py-2">
                  No GitHub PAT accounts connected yet.
                </p>
              ) : (
                accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-2.5 rounded-lg bg-surface-secondary border border-border-subtle flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-primary truncate">
                        {acc.label}
                      </p>
                      <p className="text-[11px] font-mono text-text-secondary">
                        @{acc.username} · {acc.projectCount ?? 0} repos
                      </p>
                    </div>
                    <span className="text-[11px] text-text-muted shrink-0">
                      {acc.lastSyncAt
                        ? formatDistanceToNow(new Date(acc.lastSyncAt), {
                            addSuffix: true,
                          })
                        : 'Ready'}
                    </span>
                  </div>
                ))
              )}
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                disabled={syncingAll}
                onClick={syncAllRepos}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`}
                />
                <span>
                  {syncingAll ? 'Syncing Repositories...' : 'Sync All Repos'}
                </span>
              </Button>
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card>
            <CardHeader className="border-b border-border-subtle py-3.5">
              <CardTitle>Recent Activity</CardTitle>
            </CardHeader>
            <CardContent className="pt-3 divide-y divide-border-subtle">
              {recentActivity.length === 0 ? (
                <p className="text-xs text-text-secondary py-4 text-center">
                  No recorded task or request activity yet.
                </p>
              ) : (
                recentActivity.map((act) => (
                  <div
                    key={act.id}
                    className="py-2.5 first:pt-1 last:pb-1 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      {act.onOpen ? (
                        <button
                          type="button"
                          onClick={act.onOpen}
                          className="text-xs font-medium text-text-primary hover:text-primary text-left line-clamp-1"
                        >
                          {act.title}
                        </button>
                      ) : (
                        <Link
                          href={act.href || '/clients?tab=requests'}
                          className="text-xs font-medium text-text-primary hover:text-primary line-clamp-1"
                        >
                          {act.title}
                        </Link>
                      )}
                      <p className="text-[11px] text-text-secondary truncate">
                        {act.kind} · {act.context}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-text-muted shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {formatDistanceToNow(new Date(act.timestamp), {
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
  );
}
