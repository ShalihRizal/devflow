'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useWorkspace } from '@/context/WorkspaceContext';
import { getRepoSyncMeta } from '@/lib/workspace-helpers';
import type { SwimlaneMode } from '@/components/KanbanBoard';
import { RepositoryCard } from '@/components/ui/cards';
import { SearchInput, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/ui/feedback';
import {
  Layers,
  Plus,
  RefreshCw,
  Bug,
  LayoutGrid,
  Table2,
  FolderGit2,
} from 'lucide-react';

const KanbanBoard = dynamic(
  () => import('@/components/KanbanBoard').then((m) => m.KanbanBoard),
  { loading: () => <LoadingState label="Loading Kanban board..." /> }
);

const GitHubAccountsView = dynamic(
  () =>
    import('@/components/GitHubAccountsView').then((m) => m.GitHubAccountsView),
  { loading: () => <LoadingState label="Loading GitHub accounts..." /> }
);

const TaskTableView = dynamic(
  () => import('@/components/TaskTableView').then((m) => m.TaskTableView),
  { loading: () => <LoadingState label="Loading bugs and issues table..." /> }
);

function DevelopmentContent() {
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') || 'kanban';
  const projectParam = searchParams.get('project');

  const {
    tasks,
    projects,
    accounts,
    clients,
    loading,
    error,
    syncingAll,
    syncingProjectIds,
    syncErrors,
    refreshAll,
    moveTask,
    quickCreateTask,
    toggleSubtask,
    addSubtask,
    setSelectedTask,
    openCreateTaskModal,
    openCreateProjectModal,
    pushTaskToGitHub,
    syncProjectRepo,
    syncAllRepos,
    showToast,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterProjectId, setFilterProjectId] = useState(projectParam || 'ALL');
  const [filterAccountId, setFilterAccountId] = useState('ALL');
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [filterAssignee, setFilterAssignee] = useState('ALL');
  const [filterType, setFilterType] = useState(tab === 'bugs' ? 'BUG' : 'ALL');
  const [swimlane, setSwimlane] = useState<SwimlaneMode>('NONE');

  // Bugs & Issues sub-view ('table' shows issue mapping cleanly; 'kanban' shows board)
  const [bugsLayout, setBugsLayout] = useState<'table' | 'kanban'>('table');
  const [repoSyncFilter, setRepoSyncFilter] = useState('ALL');
  const [pushingTaskId, setPushingTaskId] = useState<string | null>(null);

  // Cached view groups so switching between Kanban Board and Accounts/Repos preserves DOM & scroll state
  const activeGroup: 'accounts' | 'board' =
    tab === 'accounts' || tab === 'repositories' ? 'accounts' : 'board';
  const [visitedGroups, setVisitedGroups] = useState<Set<'accounts' | 'board'>>(
    () => new Set([activeGroup])
  );
  const prevGroupRef = useRef(activeGroup);
  const accountsPanelRef = useRef<HTMLDivElement | null>(null);
  const boardPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisitedGroups((prev) => {
      if (prev.has(activeGroup)) return prev;
      const next = new Set(prev);
      next.add(activeGroup);
      return next;
    });
    if (prevGroupRef.current !== activeGroup) {
      prevGroupRef.current = activeGroup;
      const target =
        activeGroup === 'accounts'
          ? accountsPanelRef.current
          : boardPanelRef.current;
      target?.focus({ preventScroll: true });
    }
  }, [activeGroup]);

  useEffect(() => {
    if (projectParam) setFilterProjectId(projectParam);
  }, [projectParam]);

  useEffect(() => {
    if (tab === 'bugs') {
      setFilterType('ALL');
    } else if (tab === 'kanban' && filterType === 'BUG') {
      setFilterType('ALL');
    }
  }, [tab]);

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
        if (filterPriority !== 'ALL' && t.priority !== filterPriority) {
          return false;
        }
        if (filterAssignee === 'UNASSIGNED' && t.assignee) {
          return false;
        }
        if (
          filterAssignee !== 'ALL' &&
          filterAssignee !== 'UNASSIGNED' &&
          t.assignee !== filterAssignee
        ) {
          return false;
        }
        if (filterType !== 'ALL' && t.type !== filterType) {
          return false;
        }
        if (
          tab === 'bugs' &&
          filterType === 'ALL' &&
          t.type !== 'BUG' &&
          !Boolean(t.githubIssueNumber)
        ) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !t.title.toLowerCase().includes(q) &&
            !(t.description || '').toLowerCase().includes(q) &&
            !(t.project?.githubRepo || '').toLowerCase().includes(q) &&
            !(t.assignee || '').toLowerCase().includes(q) &&
            !t.labels.some((l) => l.toLowerCase().includes(q)) &&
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
      filterPriority,
      filterAssignee,
      filterType,
      tab,
      searchQuery,
    ]
  );

  const filteredRepos = useMemo(
    () =>
      projects.filter((proj) => {
        if (
          filterAccountId !== 'ALL' &&
          proj.githubAccountId !== filterAccountId
        ) {
          return false;
        }
        const meta = getRepoSyncMeta(proj, {
          syncing: Boolean(syncingProjectIds[proj.id]),
          error: syncErrors[proj.id] || null,
        });
        if (repoSyncFilter !== 'ALL' && meta.state !== repoSyncFilter) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          if (
            !proj.name.toLowerCase().includes(q) &&
            !(proj.githubRepo || '').toLowerCase().includes(q) &&
            !(proj.githubAccount?.username || '').toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      }),
    [
      projects,
      filterAccountId,
      repoSyncFilter,
      searchQuery,
      syncingProjectIds,
      syncErrors,
    ]
  );

  if (loading) return <LoadingState label="Loading development workspace..." />;
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  return (
    <div className="spa-view-host">
      {visitedGroups.has('accounts') && (
        <div
          ref={accountsPanelRef}
          tabIndex={-1}
          aria-hidden={activeGroup !== 'accounts'}
          inert={activeGroup !== 'accounts'}
          className={`spa-view focus:outline-none ${
            activeGroup !== 'accounts' ? 'inactive' : ''
          }`}
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-lg font-semibold text-text-primary tracking-tight">
                {tab === 'repositories'
                  ? 'Connected Repositories'
                  : 'GitHub Accounts & PAT Vault'}
              </h1>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={syncingAll}
                  onClick={syncAllRepos}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`}
                  />
                  <span>{syncingAll ? 'Syncing...' : 'Sync All Repos'}</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={openCreateProjectModal}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Link Project / Repo</span>
                </Button>
              </div>
            </div>

            {tab === 'repositories' && (
              <>
                <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
                  <SearchInput
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onClear={() => setSearchQuery('')}
                    placeholder="Search repo slug, project, @username..."
                    className="w-full sm:w-64"
                  />
                  <Select
                    aria-label="Filter repositories by GitHub account"
                    selectSize="sm"
                    value={filterAccountId}
                    onChange={(e) => setFilterAccountId(e.target.value)}
                    className="w-auto"
                  >
                    <option value="ALL">All GitHub Accounts</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        @{acc.username} ({acc.label})
                      </option>
                    ))}
                  </Select>
                  <Select
                    aria-label="Filter repositories by sync state"
                    selectSize="sm"
                    value={repoSyncFilter}
                    onChange={(e) => setRepoSyncFilter(e.target.value)}
                    className="w-auto"
                  >
                    <option value="ALL">All Sync States</option>
                    <option value="SYNCED">Synchronized</option>
                    <option value="NEVER_SYNCED">Never Synced</option>
                    <option value="FAILED">Failed</option>
                    <option value="LOCAL_ONLY">Local Only</option>
                  </Select>
                </search>

                {filteredRepos.length === 0 ? (
                  <EmptyState
                    icon={<FolderGit2 className="w-5 h-5" />}
                    title="No repositories"
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {filteredRepos.map((proj) => {
                      const pTasks = tasks.filter(
                        (t) => t.projectId === proj.id
                      );
                      const openCount = pTasks.filter(
                        (t) => t.status !== 'DONE'
                      ).length;
                      const syncedCount = pTasks.filter((t) =>
                        Boolean(t.githubIssueNumber)
                      ).length;
                      const syncMeta = getRepoSyncMeta(proj, {
                        syncing: Boolean(syncingProjectIds[proj.id]),
                        error: syncErrors[proj.id] || null,
                      });
                      return (
                        <RepositoryCard
                          key={proj.id}
                          project={proj}
                          syncMeta={syncMeta}
                          openTasksCount={openCount}
                          syncedIssuesCount={syncedCount}
                          syncing={Boolean(syncingProjectIds[proj.id])}
                          onSync={() => syncProjectRepo(proj.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </>
            )}

            <GitHubAccountsView
              accounts={accounts}
              projects={tab === 'repositories' ? filteredRepos : projects}
              tasks={tasks}
              clients={clients}
              syncingAll={syncingAll}
              syncingProjectIds={syncingProjectIds}
              syncErrors={syncErrors}
              mode={tab === 'repositories' ? 'repositories' : 'accounts'}
              onSyncAll={syncAllRepos}
              onSyncProject={syncProjectRepo}
              onOpenAddProject={openCreateProjectModal}
              onRefresh={refreshAll}
              onToast={showToast}
            />
          </div>
        </div>
      )}

      {visitedGroups.has('board') && (
        <div
          ref={boardPanelRef}
          tabIndex={-1}
          aria-hidden={activeGroup !== 'board'}
          inert={activeGroup !== 'board'}
          className={`spa-view focus:outline-none ${
            activeGroup !== 'board' ? 'inactive' : ''
          }`}
        >
          <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-text-primary tracking-tight">
          {tab === 'bugs' ? 'Bugs & GitHub Issues' : 'Kanban Board'}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'bugs' && (
            <div
              role="group"
              aria-label="Issues layout"
              className="inline-flex items-center rounded-lg bg-surface border border-border p-0.5"
            >
              <button
                type="button"
                aria-pressed={bugsLayout === 'table'}
                onClick={() => setBugsLayout('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${
                  bugsLayout === 'table'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Issues List</span>
              </button>
              <button
                type="button"
                aria-pressed={bugsLayout === 'kanban'}
                onClick={() => setBugsLayout('kanban')}
                className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${
                  bugsLayout === 'kanban'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Board</span>
              </button>
            </div>
          )}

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
            variant="primary"
            size="sm"
            onClick={() =>
              openCreateTaskModal(
                filterProjectId !== 'ALL' ? filterProjectId : undefined
              )
            }
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Task / Bug</span>
          </Button>
        </div>
      </div>

      {/* Filter & Swimlane Toolbar */}
      <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
        <SearchInput
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onClear={() => setSearchQuery('')}
          placeholder="Filter tasks, #issue, repo, label..."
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
          aria-label="Filter by priority"
          selectSize="sm"
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Priorities</option>
          <option value="URGENT">Urgent</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </Select>

        <Select
          aria-label="Filter by assignee"
          selectSize="sm"
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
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
          aria-label="Filter by type"
          selectSize="sm"
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">
            {tab === 'bugs' ? 'Bugs & GitHub Issues' : 'All Types'}
          </option>
          <option value="BUG">Bugs Only</option>
          <option value="FEATURE">Features</option>
          <option value="TASK">Tasks</option>
          <option value="CHORE">Infra / Chores</option>
        </Select>

        {(tab !== 'bugs' || bugsLayout === 'kanban') && (
          <div className="flex items-center gap-1.5 sm:ml-auto">
            <Layers className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <label htmlFor="dev-swimlane-select" className="sr-only">
              Swimlane grouping
            </label>
            <Select
              id="dev-swimlane-select"
              selectSize="sm"
              value={swimlane}
              onChange={(e) => setSwimlane(e.target.value as SwimlaneMode)}
              className="w-auto"
            >
              <option value="NONE">Unified Board</option>
              <option value="PROJECT">Group by Project / Repo</option>
              <option value="ACCOUNT">Group by GitHub Account</option>
              <option value="CLIENT">Group by Department</option>
              <option value="PRIORITY">Group by Priority</option>
            </Select>
          </div>
        )}
      </search>

      {tab === 'bugs' && bugsLayout === 'table' ? (
        filteredTasks.length === 0 ? (
          <EmptyState
            icon={<Bug className="w-5 h-5" />}
            title="No matching issues"
          />
        ) : (
          <TaskTableView
            tasks={filteredTasks}
            caption="Bugs and GitHub Issues"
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
        )
      ) : (
          <KanbanBoard
            tasks={filteredTasks}
            projects={projects}
            swimlane={swimlane}
            defaultProjectId={
              filterProjectId !== 'ALL' ? filterProjectId : undefined
            }
            onTaskMove={moveTask}
            onSelectTask={(t) => setSelectedTask(t)}
            onQuickCreateTask={quickCreateTask}
            onSubtaskToggled={toggleSubtask}
            onSubtaskAdded={addSubtask}
          />
        )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DevelopmentPage() {
  return (
    <Suspense
      fallback={<LoadingState label="Loading development workspace..." />}
    >
      <DevelopmentContent />
    </Suspense>
  );
}
