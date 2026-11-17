'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useWorkspace } from '@/context/WorkspaceContext';
import { KANBAN_COLUMNS } from '@/lib/types';
import { TaskTableView, TaskGroupMode } from '@/components/TaskTableView';
import { Button } from '@/components/ui/button';
import { SearchInput, Select } from '@/components/ui/input';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/ui/feedback';
import { Plus, CheckSquare } from 'lucide-react';

type TaskScopeTab = 'ALL' | 'MY' | 'ASSIGNED' | 'BUGS' | 'COMPLETED';

export default function TasksPage() {
  const {
    tasks,
    projects,
    loading,
    error,
    refreshAll,
    openCreateTaskModal,
    setSelectedTask,
    pushTaskToGitHub,
  } = useWorkspace();

  const [scopeTab, setScopeTab] = useState<TaskScopeTab>('ALL');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [projectFilter, setProjectFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [grouping, setGrouping] = useState<TaskGroupMode>('NONE');
  const [pushingTaskId, setPushingTaskId] = useState<string | null>(null);

  const uniqueAssignees = useMemo(
    () =>
      Array.from(
        new Set(
          tasks
            .map((t) => t.assignee)
            .filter((a): a is string => Boolean(a && a.trim()))
        )
      ).sort(),
    [tasks]
  );

  const tabCounts = useMemo(
    () => ({
      ALL: tasks.length,
      MY: tasks.filter(
        (t) =>
          t.status !== 'DONE' &&
          ((t.assignee || '').toLowerCase().includes('alex') ||
            t.priority === 'URGENT')
      ).length,
      ASSIGNED: tasks.filter((t) => Boolean(t.assignee && t.assignee.trim()))
        .length,
      BUGS: tasks.filter(
        (t) => t.type === 'BUG' || Boolean(t.githubIssueNumber)
      ).length,
      COMPLETED: tasks.filter((t) => t.status === 'DONE').length,
    }),
    [tasks]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (
        scopeTab === 'MY' &&
        (t.status === 'DONE' ||
          (!(t.assignee || '').toLowerCase().includes('alex') &&
            t.priority !== 'URGENT'))
      ) {
        return false;
      }
      if (scopeTab === 'ASSIGNED' && !(t.assignee && t.assignee.trim())) {
        return false;
      }
      if (
        scopeTab === 'BUGS' &&
        t.type !== 'BUG' &&
        !Boolean(t.githubIssueNumber)
      ) {
        return false;
      }
      if (scopeTab === 'COMPLETED' && t.status !== 'DONE') return false;

      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (projectFilter !== 'ALL' && t.projectId !== projectFilter) return false;
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) {
        return false;
      }
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (assigneeFilter === 'UNASSIGNED' && t.assignee) return false;
      if (
        assigneeFilter !== 'ALL' &&
        assigneeFilter !== 'UNASSIGNED' &&
        t.assignee !== assigneeFilter
      ) {
        return false;
      }

      if (q) {
        const hit =
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.project?.name || '').toLowerCase().includes(q) ||
          (t.project?.githubRepo || '').toLowerCase().includes(q) ||
          (t.assignee || '').toLowerCase().includes(q) ||
          t.labels.some((l) => l.toLowerCase().includes(q)) ||
          String(t.githubIssueNumber || '').includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    tasks,
    scopeTab,
    statusFilter,
    projectFilter,
    priorityFilter,
    typeFilter,
    assigneeFilter,
    query,
  ]);

  if (loading) return <LoadingState label="Loading tasks..." />;
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  const resetFilters = () => {
    setScopeTab('ALL');
    setQuery('');
    setStatusFilter('ALL');
    setProjectFilter('ALL');
    setPriorityFilter('ALL');
    setTypeFilter('ALL');
    setAssigneeFilter('ALL');
  };

  const tabs: { id: TaskScopeTab; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Tasks', count: tabCounts.ALL },
    { id: 'MY', label: 'My Tasks', count: tabCounts.MY },
    { id: 'ASSIGNED', label: 'Assigned Tasks', count: tabCounts.ASSIGNED },
    { id: 'BUGS', label: 'Bugs & Issues', count: tabCounts.BUGS },
    { id: 'COMPLETED', label: 'Completed Tasks', count: tabCounts.COMPLETED },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-text-primary tracking-tight">
            Tasks &amp; Issues
          </h1>
          <p className="text-[13px] text-text-secondary">
            Unified engineering list across repositories, subtasks, and
            department-origin requests.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/development?tab=kanban">
            <Button variant="secondary" size="sm">
              Open Kanban Board
            </Button>
          </Link>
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

      {/* View Switcher Tabs */}
      <div className="border-b border-border overflow-x-auto">
        <div
          role="tablist"
          aria-label="Task scope views"
          className="flex items-center gap-1 min-w-max"
        >
          {tabs.map((tab) => {
            const active = scopeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setScopeTab(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                  active
                    ? 'text-primary font-medium after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-primary'
                    : 'text-text-secondary hover:text-text-primary font-medium'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] px-1.5 py-0.2 rounded bg-surface-secondary border border-border text-text-muted">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Grouping Toolbar */}
      <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Search title, #issue, label, assignee..."
          className="w-full sm:w-64"
        />

        <Select
          aria-label="Filter by project"
          selectSize="sm"
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by status"
          selectSize="sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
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
          aria-label="Filter by priority"
          selectSize="sm"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Priorities</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>

        <Select
          aria-label="Filter by type"
          selectSize="sm"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Types</option>
          <option value="TASK">Task</option>
          <option value="BUG">Bug</option>
          <option value="FEATURE">Feature</option>
          <option value="CHORE">Infra / Chore</option>
        </Select>

        <Select
          aria-label="Filter by assignee"
          selectSize="sm"
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Assignees</option>
          <option value="UNASSIGNED">Unassigned</option>
          {uniqueAssignees.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Group tasks"
          selectSize="sm"
          value={grouping}
          onChange={(e) => setGrouping(e.target.value as TaskGroupMode)}
          className="w-auto ml-auto"
        >
          <option value="NONE">No Grouping</option>
          <option value="STATUS">Group by Status</option>
          <option value="PROJECT">Group by Project</option>
          <option value="PRIORITY">Group by Priority</option>
        </Select>
      </search>

      {scopeTab === 'MY' && (
        <p className="text-[11px] text-text-muted px-1">
          Showing open tasks assigned to Alex or flagged as Urgent priority.
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="w-5 h-5" />}
          title="No tasks match this view"
          description="Try resetting your filters or create a new task."
          action={
            <Button variant="secondary" size="sm" onClick={resetFilters}>
              Reset View &amp; Filters
            </Button>
          }
        />
      ) : (
        <TaskTableView
          tasks={filtered}
          caption="Workspace Tasks Table"
          grouping={grouping}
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
  );
}
