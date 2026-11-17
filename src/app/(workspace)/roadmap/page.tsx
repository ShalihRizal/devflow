'use client';

import React, { useMemo, useState } from 'react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { KANBAN_COLUMNS } from '@/lib/types';
import { TimelineGanttView } from '@/components/TimelineGanttView';
import { SearchInput, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { LoadingState, ErrorState } from '@/components/ui/feedback';
import { Plus } from 'lucide-react';

export default function RoadmapPage() {
  const {
    tasks,
    projects,
    accounts,
    loading,
    error,
    refreshAll,
    setSelectedTask,
    shiftTaskDates,
    openCreateTaskModal,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterProjectId, setFilterProjectId] = useState('ALL');
  const [filterAccountId, setFilterAccountId] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  const visibleProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (filterProjectId !== 'ALL' && p.id !== filterProjectId) return false;
        if (
          filterAccountId !== 'ALL' &&
          p.githubAccountId !== filterAccountId
        ) {
          return false;
        }
        return true;
      }),
    [projects, filterProjectId, filterAccountId]
  );

  const filteredTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (filterProjectId !== 'ALL' && t.projectId !== filterProjectId) {
          return false;
        }
        if (
          filterAccountId !== 'ALL' &&
          t.project?.githubAccountId !== filterAccountId
        ) {
          return false;
        }
        if (filterType !== 'ALL' && t.type !== filterType) {
          return false;
        }
        if (filterStatus !== 'ALL' && t.status !== filterStatus) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !t.title.toLowerCase().includes(q) &&
            !(t.project?.githubRepo || '').toLowerCase().includes(q) &&
            !String(t.githubIssueNumber || '').includes(q)
          ) {
            return false;
          }
        }
        return true;
      }),
    [
      tasks,
      filterProjectId,
      filterAccountId,
      filterType,
      filterStatus,
      searchQuery,
    ]
  );

  if (loading) return <LoadingState label="Loading roadmap timeline..." />;
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary tracking-tight">
            Roadmap
          </h1>
          <p className="text-[13px] text-text-secondary">
            Cross-project milestones, delivery timelines, and sprint date spans.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() =>
            openCreateTaskModal(
              filterProjectId !== 'ALL' ? filterProjectId : undefined
            )
          }
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Task</span>
        </Button>
      </div>

      <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
        <SearchInput
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onClear={() => setSearchQuery('')}
          placeholder="Filter timeline..."
          className="w-full sm:w-56"
        />
        <Select
          aria-label="Filter by GitHub account"
          selectSize="sm"
          value={filterAccountId}
          onChange={(e) => setFilterAccountId(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All GitHub Accounts</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              @{acc.username}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by project"
          selectSize="sm"
          value={filterProjectId}
          onChange={(e) => setFilterProjectId(e.target.value)}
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
          aria-label="Filter by type"
          selectSize="sm"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Types</option>
          <option value="BUG">Bugs</option>
          <option value="FEATURE">Features</option>
          <option value="TASK">Tasks</option>
          <option value="CHORE">Infra</option>
        </Select>
        <Select
          aria-label="Filter by status"
          selectSize="sm"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Statuses</option>
          {KANBAN_COLUMNS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </search>

      <TimelineGanttView
        tasks={filteredTasks}
        projects={visibleProjects}
        defaultProjectId={
          filterProjectId !== 'ALL' ? filterProjectId : undefined
        }
        onSelectTask={(t) => setSelectedTask(t)}
        onShiftTaskDates={shiftTaskDates}
        onMilestoneCreated={refreshAll}
      />
    </div>
  );
}
