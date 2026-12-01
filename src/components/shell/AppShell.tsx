'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useWorkspace, ThemePreference } from '@/context/WorkspaceContext';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/input';
import { Dropdown, Modal, Drawer, Tooltip } from '@/components/ui/overlays';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  CalendarRange,
  Code2,
  Building2,
  Search,
  Bell,
  Settings,
  Menu,
  Plus,
  RefreshCw,
  ChevronDown,
  ExternalLink,
  Server,
  GitBranch,
  KeyRound,
  Bug,
  Inbox,
  Sun,
  Moon,
  Monitor,
  FolderGit2,
  AlertTriangle,
  CheckCircle2,
  History,
  MessageCircleQuestion,
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  subItems?: {
    id: string;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const PRIMARY_NAV: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    href: '/',
    icon: LayoutDashboard,
  },
  {
    id: 'projects',
    label: 'Projects',
    href: '/projects',
    icon: FolderKanban,
  },
  {
    id: 'tasks',
    label: 'Tasks',
    href: '/tasks',
    icon: CheckSquare,
  },
  {
    id: 'roadmap',
    label: 'Roadmap',
    href: '/roadmap',
    icon: CalendarRange,
  },
  {
    id: 'development',
    label: 'Development',
    href: '/development?tab=kanban',
    icon: Code2,
    subItems: [
      {
        id: 'kanban',
        label: 'Kanban Board',
        href: '/development?tab=kanban',
        icon: FolderGit2,
      },
      {
        id: 'accounts',
        label: 'GitHub Accounts',
        href: '/development?tab=accounts',
        icon: KeyRound,
      },
      {
        id: 'repositories',
        label: 'Repositories',
        href: '/development?tab=repositories',
        icon: GitBranch,
      },
      {
        id: 'bugs',
        label: 'Bugs & Issues',
        href: '/development?tab=bugs',
        icon: Bug,
      },
    ],
  },
  {
    id: 'clients',
    label: 'Departments',
    href: '/clients?tab=hub',
    icon: Building2,
    subItems: [
      {
        id: 'hub',
        label: 'Department Hub',
        href: '/clients?tab=hub',
        icon: Building2,
      },
      {
        id: 'portals',
        label: 'Department Portals',
        href: '/clients?tab=portals',
        icon: ExternalLink,
      },
      {
        id: 'requests',
        label: 'Incoming Department Requests',
        href: '/clients?tab=requests',
        icon: Inbox,
      },
      {
        id: 'history',
        label: 'Request History',
        href: '/clients?tab=history',
        icon: History,
      },
    ],
  },
];

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const {
    tasks,
    projects,
    tickets,
    clients,
    accounts,
    syncingAll,
    lastSyncedAt,
    syncAllRepos,
    openCreateTaskModal,
    openCreateProjectModal,
    openCreateRequestModal,
    setSelectedTask,
    theme,
    setTheme,
  } = useWorkspace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Global Cmd+K / Ctrl+K shortcut for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    setActiveSearchIndex(0);
  }, [searchTerm, searchOpen]);

  // Idle warmup: prefetch primary workspace routes + preload heavy split view chunks
  useEffect(() => {
    let cancelled = false;
    const warm = () => {
      if (cancelled) return;
      for (const item of PRIMARY_NAV) {
        router.prefetch(item.href.split('?')[0]);
      }
      for (const proj of projects.slice(0, 6)) {
        router.prefetch(`/projects/${proj.id}`);
      }
      void import('@/components/KanbanBoard');
      void import('@/components/TimelineGanttView');
      void import('@/components/ClientTriageView');
      void import('@/components/TaskTableView');
      void import('@/components/GitHubAccountsView');
      void import('@/components/TaskDetailModal');
      void import('@/components/ProjectFormModal');
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(warm, { timeout: 1200 });
      return () => {
        cancelled = true;
        win.cancelIdleCallback?.(idleId);
      };
    }

    const timer = window.setTimeout(warm, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [router, projects]);

  const currentTab = searchParams.get('tab');

  const isNavActive = (item: NavItem) => {
    if (item.href === '/') return pathname === '/';
    const base = item.href.split('?')[0];
    return pathname === base || pathname.startsWith(`${base}/`);
  };

  const activeNavWithSub = PRIMARY_NAV.find(
    (item) => item.subItems && isNavActive(item)
  );

  const clarificationTickets = tickets.filter((t) => t.status === 'NEEDS_INFO');
  const pendingTickets = tickets.filter(
    (t) => t.status === 'OPEN' || t.status === 'IN_REVIEW'
  );
  const completedRequestUpdates = tickets.filter(
    (t) =>
      t.convertedTaskId &&
      (t.status === 'READY_FOR_QA' ||
        t.status === 'RESOLVED' ||
        t.convertedTask?.status === 'DONE')
  );

  const nowMs = Date.now();
  const overdueTasks = tasks.filter(
    (t) =>
      t.status !== 'DONE' &&
      t.dueDate &&
      new Date(t.dueDate).getTime() < nowMs
  );
  const overdueTaskIds = new Set(overdueTasks.map((t) => t.id));
  const assignedOrUrgentTasks = tasks.filter(
    (t) =>
      t.status !== 'DONE' &&
      !overdueTaskIds.has(t.id) &&
      (Boolean(t.assignee) ||
        t.priority === 'URGENT' ||
        t.priority === 'HIGH')
  );
  const linkedRepoProjects = projects.filter((p) => Boolean(p.githubRepo));
  const attentionCount =
    overdueTasks.length + pendingTickets.length + clarificationTickets.length;

  // Global Search Results (Tasks, Projects, Departments, Department Requests, Repositories)
  const normalizedQuery = searchTerm.trim().toLowerCase();
  const matchedTasks = normalizedQuery
    ? tasks
        .filter(
          (t) =>
            t.title.toLowerCase().includes(normalizedQuery) ||
            (t.project?.name || '').toLowerCase().includes(normalizedQuery) ||
            (t.project?.githubRepo || '')
              .toLowerCase()
              .includes(normalizedQuery) ||
            (t.originTicket &&
              String(t.originTicket.ticketNumber).includes(normalizedQuery)) ||
            String(t.githubIssueNumber || '').includes(normalizedQuery)
        )
        .slice(0, 5)
    : tasks.slice(0, 4);

  const matchedProjects = normalizedQuery
    ? projects
        .filter(
          (p) =>
            p.name.toLowerCase().includes(normalizedQuery) ||
            (p.description || '').toLowerCase().includes(normalizedQuery) ||
            (p.client?.company || p.client?.name || '')
              .toLowerCase()
              .includes(normalizedQuery) ||
            (p.githubRepo || '').toLowerCase().includes(normalizedQuery)
        )
        .slice(0, 4)
    : projects.slice(0, 2);

  const matchedDepartments = normalizedQuery
    ? clients
        .filter(
          (d) =>
            (d.company || '').toLowerCase().includes(normalizedQuery) ||
            d.name.toLowerCase().includes(normalizedQuery) ||
            (d.email || '').toLowerCase().includes(normalizedQuery) ||
            d.accessKey.toLowerCase().includes(normalizedQuery)
        )
        .slice(0, 4)
    : [];

  const matchedTickets = normalizedQuery
    ? tickets
        .filter(
          (tk) =>
            tk.title.toLowerCase().includes(normalizedQuery) ||
            (tk.project?.name || '').toLowerCase().includes(normalizedQuery) ||
            (tk.client?.name || '').toLowerCase().includes(normalizedQuery) ||
            (tk.client?.company || '')
              .toLowerCase()
              .includes(normalizedQuery) ||
            String(tk.ticketNumber).includes(normalizedQuery)
        )
        .slice(0, 4)
    : pendingTickets.slice(0, 2);

  const matchedRepos = normalizedQuery
    ? linkedRepoProjects
        .filter(
          (p) =>
            (p.githubRepo || '').toLowerCase().includes(normalizedQuery) ||
            p.name.toLowerCase().includes(normalizedQuery) ||
            (p.githubAccount?.username || '')
              .toLowerCase()
              .includes(normalizedQuery)
        )
        .slice(0, 4)
    : linkedRepoProjects.slice(0, 2);

  const flatSearchActions: { key: string; onSelect: () => void }[] = [
    ...matchedTasks.map((t) => ({
      key: `task:${t.id}`,
      onSelect: () => {
        setSearchOpen(false);
        setSelectedTask(t);
      },
    })),
    ...matchedProjects.map((p) => ({
      key: `project:${p.id}`,
      onSelect: () => {
        setSearchOpen(false);
        router.push(`/projects/${p.id}`);
      },
    })),
    ...matchedDepartments.map((d) => ({
      key: `dept:${d.id}`,
      onSelect: () => {
        setSearchOpen(false);
        router.push(`/clients?tab=requests&dept=${encodeURIComponent(d.id)}`);
      },
    })),
    ...matchedTickets.map((tk) => ({
      key: `ticket:${tk.id}`,
      onSelect: () => {
        setSearchOpen(false);
        router.push(
          `/clients?tab=requests&ticket=${encodeURIComponent(tk.id)}`
        );
      },
    })),
    ...matchedRepos.map((repoProj) => ({
      key: `repo:${repoProj.id}`,
      onSelect: () => {
        setSearchOpen(false);
        router.push('/development?tab=repositories');
      },
    })),
  ];

  const getFlatIndex = (key: string) =>
    flatSearchActions.findIndex((item) => item.key === key);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (flatSearchActions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSearchIndex((prev) => (prev + 1) % flatSearchActions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSearchIndex(
        (prev) =>
          (prev - 1 + flatSearchActions.length) % flatSearchActions.length
      );
    } else if (e.key === 'Enter') {
      const target = flatSearchActions[activeSearchIndex];
      if (target) {
        e.preventDefault();
        target.onSelect();
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-app text-text-primary overflow-x-hidden">
      {/* Primary Horizontal Top Header */}
      <header className="sticky top-0 z-30 h-14 bg-surface border-b border-border">
        <div className="w-full h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          {/* Left Section: Mobile/Tablet Menu + Brand + Environment Indicator */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link
              href="/"
              className="flex items-center gap-2 shrink-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="w-7 h-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold text-xs shadow-xs">
                DF
              </span>
              <span className="text-sm font-semibold tracking-tight text-text-primary whitespace-nowrap">
                DevFlow
              </span>
            </Link>

            <div className="hidden xl:flex items-center whitespace-nowrap shrink-0">
              <span
                className="h-4 w-px bg-border mx-2"
                aria-hidden="true"
              />
              <Tooltip content="Self-hosted on local Dell PowerEdge R750 LAN">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium bg-surface-secondary border border-border text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-success shrink-0"
                    aria-hidden="true"
                  />
                  <span>PowerEdge R750 · LAN</span>
                </button>
              </Tooltip>
            </div>
          </div>

          {/* Center Section: Horizontal Primary Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-0.5 xl:gap-1 h-full shrink-0 whitespace-nowrap"
          >
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item);

              if (item.subItems) {
                return (
                  <div key={item.id} className="relative flex items-center h-full">
                    <Link
                      href={item.href}
                      prefetch={true}
                      onMouseEnter={() => router.prefetch(item.href)}
                      aria-current={active ? 'page' : undefined}
                      className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 h-8 rounded-md text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-primary-soft text-primary'
                          : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>

                    <Dropdown
                      align="left"
                      widthClass="w-52"
                      trigger={({ toggle, triggerRef, ariaProps }) => (
                        <button
                          ref={triggerRef}
                          type="button"
                          onClick={toggle}
                          aria-label={`${item.label} submenu`}
                          {...ariaProps}
                          className={`p-1 rounded-md ml-0.5 transition-colors ${
                            active
                              ? 'text-primary hover:bg-primary-soft'
                              : 'text-text-muted hover:text-text-primary hover:bg-surface-hover'
                          }`}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      )}
                    >
                      {(close) => (
                        <div className="py-1">
                          {item.subItems!.map((sub) => {
                            const SubIcon = sub.icon;
                            return (
                              <Link
                                key={sub.id}
                                href={sub.href}
                                prefetch={true}
                                onMouseEnter={() => router.prefetch(sub.href)}
                                onClick={close}
                                role="menuitem"
                                className="flex items-center gap-2.5 px-3 py-1.5 text-[13px] text-text-primary hover:bg-surface-hover transition-colors"
                              >
                                <SubIcon className="w-3.5 h-3.5 text-text-secondary" />
                                <span>{sub.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </Dropdown>
                  </div>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  prefetch={true}
                  onMouseEnter={() => router.prefetch(item.href)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-2 xl:px-2.5 h-8 rounded-md text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-primary-soft text-primary'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Section: Global Search, Quick Create, Notifications, Settings, Profile */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search (Ctrl+K)"
              className="hidden xl:inline-flex items-center justify-between gap-3 h-8 px-2.5 rounded-lg bg-surface-secondary border border-border text-xs text-text-secondary hover:text-text-primary hover:border-border-strong transition-colors w-44"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Search className="w-3.5 h-3.5 text-text-muted shrink-0" />
                <span className="truncate">Search...</span>
              </span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-surface border border-border rounded text-text-muted">
                ⌘K
              </kbd>
            </button>

            <Tooltip content="Search (Ctrl+K)">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search"
                className="xl:hidden p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover"
              >
                <Search className="w-4 h-4" />
              </button>
            </Tooltip>

            {/* Quick Actions Dropdown */}
            <Dropdown
              align="right"
              widthClass="w-60"
              trigger={({ toggle, triggerRef, ariaProps }) => (
                <Button
                  ref={triggerRef}
                  variant="primary"
                  size="sm"
                  onClick={toggle}
                  aria-label="Quick actions"
                  {...ariaProps}
                  className="hidden sm:inline-flex"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">New</span>
                  <ChevronDown className="w-3 h-3 opacity-80" />
                </Button>
              )}
            >
              {(close) => (
                <div className="py-1">
                  <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    Quick Actions
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      openCreateTaskModal();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-text-primary hover:bg-surface-hover text-left"
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="font-medium">New Task / Bug</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      openCreateProjectModal();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-text-primary hover:bg-surface-hover text-left"
                  >
                    <FolderKanban className="w-3.5 h-3.5 text-info shrink-0" />
                    <span className="font-medium">New Project</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      openCreateRequestModal();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-text-primary hover:bg-surface-hover text-left"
                  >
                    <Inbox className="w-3.5 h-3.5 text-warning shrink-0" />
                    <span className="font-medium">New Department Request</span>
                  </button>
                  <div className="my-1 border-t border-border" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={syncingAll}
                    onClick={() => {
                      close();
                      syncAllRepos();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-text-primary hover:bg-surface-hover text-left disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-success shrink-0 ${
                        syncingAll ? 'animate-spin' : ''
                      }`}
                    />
                    <span className="font-medium">
                      {syncingAll ? 'Syncing GitHub...' : 'Sync GitHub Repos'}
                    </span>
                  </button>
                </div>
              )}
            </Dropdown>

            {/* Notifications Dropdown */}
            <Dropdown
              align="right"
              widthClass="w-80 sm:w-96"
              trigger={({ toggle, triggerRef, ariaProps }) => (
                <button
                  ref={triggerRef}
                  type="button"
                  onClick={toggle}
                  aria-label={`Notifications (${attentionCount} needing attention)`}
                  {...ariaProps}
                  className="relative p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {attentionCount > 0 && (
                    <span
                      className={`absolute top-1 right-1 w-2 h-2 rounded-full ring-2 ring-surface ${
                        overdueTasks.length > 0 ? 'bg-danger' : 'bg-warning'
                      }`}
                    />
                  )}
                </button>
              )}
            >
              {(close) => (
                <div className="divide-y divide-border">
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-text-primary">
                      Engineering Notifications
                    </span>
                    <span className="text-[11px] font-mono text-text-secondary">
                      {overdueTasks.length} overdue ·{' '}
                      {pendingTickets.length + clarificationTickets.length}{' '}
                      requests
                    </span>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle">
                    {/* 1. Requests Needing Clarification */}
                    {clarificationTickets.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3.5 py-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-warning">
                          <MessageCircleQuestion className="w-3 h-3" />
                          <span>
                            Clarification Needed ({clarificationTickets.length})
                          </span>
                        </div>
                        {clarificationTickets.slice(0, 3).map((tk) => (
                          <Link
                            key={tk.id}
                            href={`/clients?tab=requests&ticket=${encodeURIComponent(
                              tk.id
                            )}`}
                            onClick={close}
                            role="menuitem"
                            className="block px-3.5 py-2 hover:bg-surface-hover transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
                              <span className="font-mono font-medium text-primary">
                                Req #{tk.ticketNumber} ·{' '}
                                {tk.client?.company || tk.client?.name}
                              </span>
                              <StatusBadge status={tk.status} size="xs" />
                            </div>
                            <p className="text-xs font-medium text-text-primary truncate mt-0.5">
                              {tk.title}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* 2. Overdue Tasks */}
                    {overdueTasks.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3.5 py-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-danger">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Overdue Tasks ({overdueTasks.length})</span>
                        </div>
                        {overdueTasks.slice(0, 3).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              close();
                              setSelectedTask(t);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-surface-hover transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-text-primary truncate">
                                {t.title}
                              </p>
                              <p className="text-[11px] text-danger truncate">
                                Due{' '}
                                {new Date(t.dueDate!).toLocaleDateString(
                                  undefined,
                                  { month: 'short', day: 'numeric' }
                                )}{' '}
                                · {t.project?.name || 'Workspace'}
                              </p>
                            </div>
                            <PriorityIndicator priority={t.priority} compact />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 3. Incoming Department Requests */}
                    {pendingTickets.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3.5 py-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-warning">
                          <Inbox className="w-3 h-3" />
                          <span>
                            Department Requests ({pendingTickets.length})
                          </span>
                        </div>
                        {pendingTickets.slice(0, 3).map((tk) => (
                          <Link
                            key={tk.id}
                            href={`/clients?tab=requests&ticket=${encodeURIComponent(
                              tk.id
                            )}`}
                            onClick={close}
                            role="menuitem"
                            className="block px-3.5 py-2 hover:bg-surface-hover transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
                              <span className="font-mono font-medium text-primary">
                                Req #{tk.ticketNumber} ·{' '}
                                {tk.client?.company || tk.client?.name}
                              </span>
                              <StatusBadge status={tk.status} size="xs" />
                            </div>
                            <p className="text-xs font-medium text-text-primary truncate mt-0.5">
                              {tk.title}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* 4. Engineering Progress Affecting Requests */}
                    {completedRequestUpdates.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3.5 py-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-success">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>
                            Completed / Ready for Dept QA (
                            {completedRequestUpdates.length})
                          </span>
                        </div>
                        {completedRequestUpdates.slice(0, 2).map((tk) => (
                          <Link
                            key={tk.id}
                            href={`/clients?tab=requests&ticket=${encodeURIComponent(
                              tk.id
                            )}`}
                            onClick={close}
                            role="menuitem"
                            className="block px-3.5 py-2 hover:bg-surface-hover transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary">
                              <span className="font-mono font-medium text-success">
                                Req #{tk.ticketNumber} ·{' '}
                                {tk.client?.company || tk.client?.name}
                              </span>
                              <StatusBadge status={tk.status} size="xs" />
                            </div>
                            <p className="text-xs font-medium text-text-primary truncate mt-0.5">
                              {tk.title}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* 5. Active Task Assignments / Urgent Queue */}
                    {assignedOrUrgentTasks.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3.5 py-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-info">
                          <CheckSquare className="w-3 h-3" />
                          <span>
                            Task Assignments &amp; Urgent (
                            {assignedOrUrgentTasks.length})
                          </span>
                        </div>
                        {assignedOrUrgentTasks.slice(0, 3).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              close();
                              setSelectedTask(t);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-surface-hover transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-text-primary truncate">
                                {t.title}
                              </p>
                              <p className="text-[11px] text-text-secondary truncate">
                                {t.assignee
                                  ? `Assigned to ${t.assignee}`
                                  : 'Priority escalation'}{' '}
                                · {t.project?.name || 'Workspace'}
                              </p>
                            </div>
                            <StatusBadge status={t.status} size="xs" />
                          </button>
                        ))}
                      </div>
                    )}

                    {overdueTasks.length === 0 &&
                      pendingTickets.length === 0 &&
                      clarificationTickets.length === 0 &&
                      completedRequestUpdates.length === 0 &&
                      assignedOrUrgentTasks.length === 0 && (
                        <div className="px-3.5 py-5 text-xs text-text-secondary text-center">
                          No overdue tasks or pending department requests.
                        </div>
                      )}

                    {/* 4. GitHub Sync Status (Live session state) */}
                    <div className="px-3.5 py-2.5 bg-surface-secondary/60 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            syncingAll ? 'text-info' : 'text-success'
                          }`}
                        />
                        <div className="min-w-0 text-[11px]">
                          <p className="font-medium text-text-primary truncate">
                            {syncingAll
                              ? `Syncing ${linkedRepoProjects.length} repositories...`
                              : lastSyncedAt
                              ? `GitHub synced at ${new Date(
                                  lastSyncedAt
                                ).toLocaleTimeString()}`
                              : `GitHub sync ready (${accounts.length} PAT · ${linkedRepoProjects.length} repos)`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={syncingAll}
                        onClick={() => syncAllRepos()}
                        className="text-[11px] font-medium text-primary hover:underline shrink-0 disabled:opacity-50"
                      >
                        {syncingAll ? 'Syncing...' : 'Sync now'}
                      </button>
                    </div>
                  </div>

                  <div className="px-3.5 py-2 bg-surface-secondary flex items-center justify-between gap-2">
                    <Link
                      href="/tasks"
                      onClick={close}
                      className="text-xs text-text-secondary hover:text-text-primary"
                    >
                      All Tasks →
                    </Link>
                    <Link
                      href="/clients?tab=requests"
                      onClick={close}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Department Triage →
                    </Link>
                  </div>
                </div>
              )}
            </Dropdown>

            {/* Settings Access */}
            <Tooltip content="Workspace & theme settings">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Workspace settings"
                className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors"
              >
                <Settings className="w-4 h-4" />
              </button>
            </Tooltip>

            {/* User Profile Dropdown */}
            <Dropdown
              align="right"
              widthClass="w-60"
              trigger={({ toggle, triggerRef, ariaProps }) => (
                <button
                  ref={triggerRef}
                  type="button"
                  onClick={toggle}
                  aria-label="User profile menu"
                  {...ariaProps}
                  className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-md hover:bg-surface-hover transition-colors"
                >
                  <span className="w-6 h-6 rounded-full bg-primary-soft border border-primary/25 text-primary text-[11px] font-semibold flex items-center justify-center">
                    DF
                  </span>
                  <ChevronDown className="w-3 h-3 text-text-muted hidden sm:block" />
                </button>
              )}
            >
              {(close) => (
                <div className="divide-y divide-border">
                  <div className="px-3.5 py-2.5">
                    <p className="text-xs font-semibold text-text-primary">
                      Engineering Workspace
                    </p>
                    <p className="text-[11px] text-text-secondary truncate">
                      {accounts.length} GitHub PAT accounts connected
                    </p>
                  </div>

                  <div className="py-1">
                    <Link
                      href="/development?tab=accounts"
                      onClick={close}
                      role="menuitem"
                      className="flex items-center gap-2 px-3.5 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-text-secondary" />
                      <span>GitHub Accounts ({accounts.length})</span>
                    </Link>
                    <Link
                      href="/portal"
                      onClick={close}
                      role="menuitem"
                      className="flex items-center gap-2 px-3.5 py-1.5 text-xs text-text-primary hover:bg-surface-hover"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-text-secondary" />
                      <span>Department Request Portal</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        setSettingsOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-1.5 text-xs text-text-primary hover:bg-surface-hover text-left"
                    >
                      <Settings className="w-3.5 h-3.5 text-text-secondary" />
                      <span>Appearance & Server Info</span>
                    </button>
                  </div>
                </div>
              )}
            </Dropdown>
          </div>
        </div>
      </header>

      {/* Contextual Secondary Navigation (for Development & Departments) */}
      {activeNavWithSub?.subItems && (
        <div className="bg-surface border-b border-border">
          <nav
            aria-label={`${activeNavWithSub.label} sub-navigation`}
            className="w-full px-4 sm:px-6 lg:px-8 h-11 flex items-center justify-between gap-4 overflow-x-auto"
          >
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs font-semibold text-text-muted pr-2 border-r border-border mr-1 hidden sm:inline">
                {activeNavWithSub.label}
              </span>
              {activeNavWithSub.subItems.map((sub, idx) => {
                const SubIcon = sub.icon;
                const active =
                  currentTab === sub.id || (!currentTab && idx === 0);
                return (
                  <Link
                    key={sub.id}
                    href={sub.href}
                    prefetch={true}
                    onMouseEnter={() => router.prefetch(sub.href)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-surface-secondary text-text-primary border border-border shadow-xs'
                        : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                    }`}
                  >
                    <SubIcon
                      className={`w-3.5 h-3.5 ${
                        active ? 'text-primary' : 'text-text-muted'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{sub.label}</span>
                  </Link>
                );
              })}
            </div>

            {activeNavWithSub.id === 'clients' && (
              <Link
                href="/portal"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline whitespace-nowrap shrink-0"
              >
                <span>Open Department Portal</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            )}
          </nav>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5">
        {children}
      </main>

      {/* Mobile & Tablet Navigation Drawer */}
      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="DevFlow Navigation"
        side="left"
      >
        <div className="space-y-5">
          <div className="px-2.5 py-2 rounded-lg bg-surface-secondary border border-border flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-text-primary">
              <Server className="w-3.5 h-3.5 text-success" />
              PowerEdge R750 · LAN
            </span>
            <span className="text-[11px] text-text-muted">Online</span>
          </div>

          <nav aria-label="Mobile navigation" className="space-y-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item);
              return (
                <div key={item.id} className="space-y-1">
                  <Link
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-primary-soft text-primary'
                        : 'text-text-primary hover:bg-surface-hover'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                  {item.subItems && (
                    <div className="pl-6 space-y-0.5">
                      {item.subItems.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <Link
                            key={sub.id}
                            href={sub.href}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover"
                          >
                            <SubIcon className="w-3.5 h-3.5" />
                            <span>{sub.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-border space-y-2">
            <Button
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => {
                setMobileMenuOpen(false);
                openCreateTaskModal();
              }}
            >
              <Plus className="w-4 h-4" />
              <span>New Task / Bug</span>
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openCreateProjectModal();
                }}
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>New Project</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => {
                  setMobileMenuOpen(false);
                  openCreateRequestModal();
                }}
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>New Request</span>
              </Button>
            </div>
            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => {
                setMobileMenuOpen(false);
                syncAllRepos();
              }}
            >
              <RefreshCw className="w-4 h-4" />
              <span>Sync GitHub Repos</span>
            </Button>
          </div>
        </div>
      </Drawer>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search Workspace"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4" onKeyDown={handleSearchKeyDown}>
          <SearchInput
            autoFocus
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onClear={() => setSearchTerm('')}
            placeholder="Search tasks, projects, department requests, or owner/repo..."
          />

          <div className="space-y-4 max-h-96 overflow-y-auto pr-0.5">
            {matchedTasks.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted px-1">
                  Tasks &amp; Issues ({matchedTasks.length})
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border overflow-hidden">
                  {matchedTasks.map((t) => {
                    const flatIdx = getFlatIndex(`task:${t.id}`);
                    const isActive = flatIdx === activeSearchIndex;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onMouseEnter={() => setActiveSearchIndex(flatIdx)}
                        onClick={() => {
                          setSearchOpen(false);
                          setSelectedTask(t);
                        }}
                        aria-selected={isActive}
                        className={`w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                          isActive
                            ? 'bg-primary-soft/60'
                            : 'bg-surface hover:bg-surface-hover'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-text-primary truncate">
                            {t.title}
                          </p>
                          <p className="text-[11px] text-text-secondary truncate">
                            {t.project?.name}
                            {t.githubIssueNumber
                              ? ` · #${t.githubIssueNumber}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <PriorityIndicator priority={t.priority} compact />
                          <StatusBadge status={t.status} size="xs" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {matchedProjects.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted px-1">
                  Projects ({matchedProjects.length})
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border overflow-hidden">
                  {matchedProjects.map((p) => {
                    const flatIdx = getFlatIndex(`project:${p.id}`);
                    const isActive = flatIdx === activeSearchIndex;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onMouseEnter={() => setActiveSearchIndex(flatIdx)}
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(`/projects/${p.id}`);
                        }}
                        aria-selected={isActive}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                          isActive
                            ? 'bg-primary-soft/60'
                            : 'bg-surface hover:bg-surface-hover'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="text-xs font-medium text-text-primary truncate">
                            {p.name}
                          </span>
                          {p.client && (
                            <span className="text-[11px] text-text-muted truncate hidden sm:inline">
                              · {p.client.company || p.client.name}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-text-secondary shrink-0">
                          {p.githubRepo || 'Local'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {matchedDepartments.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted px-1">
                  Departments ({matchedDepartments.length})
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border overflow-hidden">
                  {matchedDepartments.map((d) => {
                    const flatIdx = getFlatIndex(`dept:${d.id}`);
                    const isActive = flatIdx === activeSearchIndex;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onMouseEnter={() => setActiveSearchIndex(flatIdx)}
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(
                            `/clients?tab=requests&dept=${encodeURIComponent(
                              d.id
                            )}`
                          );
                        }}
                        aria-selected={isActive}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                          isActive
                            ? 'bg-primary-soft/60'
                            : 'bg-surface hover:bg-surface-hover'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-text-primary truncate">
                              {d.company || d.name}
                            </p>
                            <p className="text-[11px] text-text-secondary truncate">
                              {d.name}
                              {d.email ? ` · ${d.email}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-text-muted shrink-0">
                          {d.accessKey}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {matchedTickets.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted px-1">
                  Department Requests ({matchedTickets.length})
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border overflow-hidden">
                  {matchedTickets.map((tk) => {
                    const flatIdx = getFlatIndex(`ticket:${tk.id}`);
                    const isActive = flatIdx === activeSearchIndex;
                    return (
                      <button
                        key={tk.id}
                        type="button"
                        onMouseEnter={() => setActiveSearchIndex(flatIdx)}
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(
                            `/clients?tab=requests&ticket=${encodeURIComponent(
                              tk.id
                            )}`
                          );
                        }}
                        aria-selected={isActive}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                          isActive
                            ? 'bg-primary-soft/60'
                            : 'bg-surface hover:bg-surface-hover'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-text-primary truncate">
                            #{tk.ticketNumber} {tk.title}
                          </p>
                          <p className="text-[11px] text-text-secondary truncate">
                            {tk.client?.company || tk.client?.name}
                            {tk.project?.name ? ` · ${tk.project.name}` : ''}
                          </p>
                        </div>
                        <StatusBadge status={tk.status} size="xs" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {matchedRepos.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted px-1">
                  Repositories ({matchedRepos.length})
                </p>
                <div className="divide-y divide-border-subtle rounded-lg border border-border overflow-hidden">
                  {matchedRepos.map((repoProj) => {
                    const flatIdx = getFlatIndex(`repo:${repoProj.id}`);
                    const isActive = flatIdx === activeSearchIndex;
                    return (
                      <button
                        key={repoProj.id}
                        type="button"
                        onMouseEnter={() => setActiveSearchIndex(flatIdx)}
                        onClick={() => {
                          setSearchOpen(false);
                          router.push('/development?tab=repositories');
                        }}
                        aria-selected={isActive}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-3 text-left transition-colors ${
                          isActive
                            ? 'bg-primary-soft/60'
                            : 'bg-surface hover:bg-surface-hover'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GitBranch className="w-3.5 h-3.5 text-text-muted shrink-0" />
                          <span className="text-xs font-mono font-medium text-text-primary truncate">
                            {repoProj.githubRepo}
                          </span>
                        </div>
                        <span className="text-[11px] text-text-secondary shrink-0">
                          {repoProj.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {normalizedQuery && flatSearchActions.length === 0 && (
              <p className="text-xs text-text-secondary text-center py-6">
                No workspace items match &ldquo;{searchTerm}&rdquo;.
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-border flex items-center justify-between text-[11px] text-text-muted">
            <span>↑↓ navigate · ↵ open · Esc close</span>
            <span>{flatSearchActions.length} results shown</span>
          </div>
        </div>
      </Modal>

      {/* Workspace Settings Modal (Appearance + Server Diagnostics) */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Workspace Settings"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-5">
          {/* Theme Switcher */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-text-primary">
              Appearance Theme
            </legend>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {(
                [
                  { id: 'light', label: 'Light (Default)', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as {
                  id: ThemePreference;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    aria-pressed={active}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-primary-soft border-primary text-primary'
                        : 'bg-surface-secondary border-border text-text-secondary hover:text-text-primary hover:border-border-strong'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Bare-Metal Server Info */}
          <div className="p-3.5 rounded-lg bg-surface-secondary border border-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-text-primary">
                Host Environment
              </span>
              <span className="font-mono text-[11px] text-success font-medium">
                Dell PowerEdge R750 · LAN
              </span>
            </div>
            <div className="flex items-center justify-between text-text-secondary">
              <span>Connected GitHub Accounts</span>
              <span className="font-mono text-text-primary">
                {accounts.length} PATs
              </span>
            </div>
            <div className="flex items-center justify-between text-text-secondary">
              <span>Last Manual Sync</span>
              <span className="font-mono text-text-primary">
                {lastSyncedAt
                  ? new Date(lastSyncedAt).toLocaleTimeString()
                  : 'Ready'}
              </span>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-border">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setSettingsOpen(false)}
            >
              Done
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-app text-text-secondary flex items-center justify-center text-xs">
          Initializing DevFlow workspace...
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
