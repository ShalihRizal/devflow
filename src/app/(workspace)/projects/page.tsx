'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useWorkspace } from '@/context/WorkspaceContext';
import { ProjectCard } from '@/components/ui/cards';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SearchInput, Select } from '@/components/ui/input';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/ui/feedback';
import {
  getProjectHealth,
  getRepoSyncMeta,
  healthToneToBadgeVariant,
} from '@/lib/workspace-helpers';
import {
  Plus,
  FolderKanban,
  LayoutGrid,
  List,
  ArrowUpDown,
  GitBranch,
  RefreshCw,
  Pencil,
  Building2,
  Flag,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

type ViewMode = 'grid' | 'list';
type SortKey = 'name' | 'department' | 'health' | 'completion' | 'activity';
type SortDir = 'ascending' | 'descending';

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export default function ProjectsPage() {
  const router = useRouter();
  const {
    projects,
    tasks,
    accounts,
    clients,
    loading,
    error,
    syncingProjectIds,
    syncErrors,
    refreshAll,
    syncProjectRepo,
    openCreateProjectModal,
    openEditProjectModal,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [accountFilter, setAccountFilter] = useState('ALL');
  const [healthFilter, setHealthFilter] = useState('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const enrichedProjects = useMemo(() => {
    const nowMs = Date.now();
    return projects.map((project) => ({
      project,
      health: getProjectHealth(project, tasks, nowMs),
      syncMeta: getRepoSyncMeta(project, {
        syncing: Boolean(syncingProjectIds[project.id]),
        error: syncErrors[project.id] || null,
      }),
    }));
  }, [projects, tasks, syncingProjectIds, syncErrors]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedProjects
      .filter(({ project, health }) => {
        if (deptFilter === 'INTERNAL' && project.clientId) return false;
        if (
          deptFilter !== 'ALL' &&
          deptFilter !== 'INTERNAL' &&
          project.clientId !== deptFilter
        ) {
          return false;
        }
        if (accountFilter === 'LOCAL' && project.githubAccountId) return false;
        if (
          accountFilter !== 'ALL' &&
          accountFilter !== 'LOCAL' &&
          project.githubAccountId !== accountFilter
        ) {
          return false;
        }
        if (healthFilter !== 'ALL' && health.statusLabel !== healthFilter) {
          return false;
        }
        if (q) {
          const match =
            project.name.toLowerCase().includes(q) ||
            (project.description || '').toLowerCase().includes(q) ||
            (project.githubRepo || '').toLowerCase().includes(q) ||
            (project.client?.company || project.client?.name || '')
              .toLowerCase()
              .includes(q);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const factor = sortDir === 'ascending' ? 1 : -1;
        switch (sortKey) {
          case 'department': {
            const aDept =
              a.project.client?.company || a.project.client?.name || 'Internal';
            const bDept =
              b.project.client?.company || b.project.client?.name || 'Internal';
            return factor * collator.compare(aDept, bDept);
          }
          case 'health':
            return (
              factor *
              collator.compare(a.health.statusLabel, b.health.statusLabel)
            );
          case 'completion':
            return factor * (a.health.completionPct - b.health.completionPct);
          case 'activity': {
            const aTime = a.health.lastActivityAt
              ? new Date(a.health.lastActivityAt).getTime()
              : 0;
            const bTime = b.health.lastActivityAt
              ? new Date(b.health.lastActivityAt).getTime()
              : 0;
            return factor * (aTime - bTime);
          }
          case 'name':
          default:
            return factor * collator.compare(a.project.name, b.project.name);
        }
      });
  }, [
    enrichedProjects,
    deptFilter,
    accountFilter,
    healthFilter,
    query,
    sortKey,
    sortDir,
  ]);

  if (loading) return <LoadingState label="Loading projects..." />;
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  const toggleSort = (nextKey: SortKey, label: string) => {
    const nextDir: SortDir =
      sortKey === nextKey && sortDir === 'ascending'
        ? 'descending'
        : 'ascending';
    setSortKey(nextKey);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Sorted projects by ${label}, ${nextDir}, ${filtered.length} rows`
    );
  };

  const resetFilters = () => {
    setQuery('');
    setDeptFilter('ALL');
    setAccountFilter('ALL');
    setHealthFilter('ALL');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-text-primary tracking-tight">
            Projects
          </h1>
          <p className="text-[13px] text-text-secondary">
            Engineering workspaces across internal initiatives and client
            deliveries on PowerEdge R750 · {projects.length} total projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle */}
          <div
            role="group"
            aria-label="Project layout view"
            className="inline-flex items-center rounded-lg bg-surface border border-border p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-primary-soft text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-primary-soft text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={openCreateProjectModal}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Project</span>
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
        <SearchInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery('')}
          placeholder="Search projects, owner/repo, department..."
          className="w-full sm:w-64"
        />

        <Select
          aria-label="Filter by department or sponsor"
          selectSize="sm"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Departments &amp; Sponsors</option>
          <option value="INTERNAL">Internal / Standalone</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.company || c.name}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by GitHub account"
          selectSize="sm"
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All GitHub Accounts</option>
          <option value="LOCAL">Local Only (No PAT)</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              @{a.username} ({a.label})
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter by health state"
          selectSize="sm"
          value={healthFilter}
          onChange={(e) => setHealthFilter(e.target.value)}
          className="w-auto"
        >
          <option value="ALL">All Health States</option>
          <option value="Needs Attention">Needs Attention</option>
          <option value="Active">Active</option>
          <option value="Planned">Planned</option>
          <option value="Completed">Completed</option>
          <option value="Unstarted">Unstarted</option>
        </Select>

        <span className="text-xs text-text-muted ml-auto px-1">
          {filtered.length} of {projects.length} shown
        </span>
      </search>

      {/* Screen-reader sort status */}
      <div role="status" aria-live="polite" className="sr-only">
        {sortAnnouncement}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-5 h-5" />}
          title="No matching projects"
          description="Create a new project or reset your filters."
          action={
            projects.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Reset Filters
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateProjectModal}
              >
                Create Project
              </Button>
            )
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(({ project, health, syncMeta }) => (
            <ProjectCard
              key={project.id}
              project={project}
              totalTasks={health.totalTasks}
              completedTasks={health.completedTasks}
              health={health}
              syncMeta={syncMeta}
              syncing={Boolean(syncingProjectIds[project.id])}
              onSync={
                project.githubRepo
                  ? () => syncProjectRepo(project.id)
                  : undefined
              }
              onEdit={() => openEditProjectModal(project)}
              onOpenBoard={() =>
                router.push(
                  `/development?tab=kanban&project=${encodeURIComponent(
                    project.id
                  )}`
                )
              }
            />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="projects-table-caption"
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[820px] text-left border-collapse">
              <caption id="projects-table-caption" className="sr-only">
                DevFlow Projects Directory
              </caption>
              <thead>
                <tr className="border-b border-border bg-surface-secondary text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  <th
                    scope="col"
                    aria-sort={sortKey === 'name' ? sortDir : undefined}
                    className="p-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('name', 'Project')}
                      className="w-full py-2.5 px-4 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span>Project &amp; Repo</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'department' ? sortDir : undefined}
                    className="p-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('department', 'Department')}
                      className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span>Department / Scope</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'health' ? sortDir : undefined}
                    className="p-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('health', 'Status')}
                      className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span>Health</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'completion' ? sortDir : undefined}
                    className="p-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('completion', 'Completion')}
                      className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span>Progress</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Next Milestone
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortKey === 'activity' ? sortDir : undefined}
                    className="p-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort('activity', 'Last Activity')}
                      className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span>Last Activity</span>
                      <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col" className="py-2.5 px-4 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[13px]">
                {filtered.map(({ project, health, syncMeta }) => (
                  <tr
                    key={project.id}
                    className="hover:bg-surface-hover transition-colors"
                  >
                    <td className="py-3 px-4">
                      <Link
                        href={`/projects/${project.id}`}
                        className="flex items-start gap-2.5 group"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 mt-1"
                          style={{ backgroundColor: project.color }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <span className="font-semibold text-text-primary group-hover:text-primary block truncate">
                            {project.name}
                          </span>
                          <span className="text-[11px] font-mono text-text-secondary inline-flex items-center gap-1">
                            <GitBranch
                              className="w-3 h-3 text-text-muted"
                              aria-hidden="true"
                            />
                            {project.githubRepo || 'Local Only'}
                            {project.githubAccount
                              ? ` · @${project.githubAccount.username}`
                              : ''}
                          </span>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {project.client ? (
                        <Badge variant="outline" size="xs">
                          <Building2 className="w-2.5 h-2.5" aria-hidden="true" />
                          {project.client.company || project.client.name}
                        </Badge>
                      ) : (
                        <span className="text-xs text-text-muted">
                          Internal / Standalone
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="space-y-0.5">
                        <Badge
                          variant={healthToneToBadgeVariant(health.statusTone)}
                          size="xs"
                        >
                          {health.statusLabel}
                        </Badge>
                        <p className="text-[11px] text-text-muted">
                          {health.statusReason}
                        </p>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="w-28 space-y-1">
                        <div className="flex justify-between text-[11px] font-mono text-text-secondary">
                          <span>
                            {health.completedTasks}/{health.totalTasks}
                          </span>
                          <span>{health.completionPct}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-secondary overflow-hidden border border-border-subtle">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${health.completionPct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs">
                      {health.nextMilestone ? (
                        <span className="inline-flex items-center gap-1 text-text-secondary">
                          <Flag
                            className="w-3 h-3 text-warning shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate max-w-[140px]">
                            {health.nextMilestone.title}
                          </span>
                          {health.nextMilestone.dueDate && (
                            <span className="font-mono text-[11px] text-text-muted">
                              (
                              {format(
                                new Date(health.nextMilestone.dueDate),
                                'MMM d'
                              )}
                              )
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs text-text-secondary">
                      <div>
                        {health.lastActivityAt
                          ? formatDistanceToNow(
                              new Date(health.lastActivityAt),
                              { addSuffix: true }
                            )
                          : 'No activity'}
                      </div>
                      <span className="text-[11px] text-text-muted">
                        {syncMeta.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        {project.githubRepo && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Sync ${project.name}`}
                            disabled={Boolean(syncingProjectIds[project.id])}
                            onClick={() => syncProjectRepo(project.id)}
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${
                                syncingProjectIds[project.id]
                                  ? 'animate-spin'
                                  : ''
                              }`}
                            />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${project.name}`}
                          onClick={() => openEditProjectModal(project)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Link href={`/projects/${project.id}`}>
                          <Button variant="secondary" size="xs">
                            Open
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
