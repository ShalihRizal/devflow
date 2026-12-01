'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  TaskDTO,
  ProjectDTO,
  GitHubAccountDTO,
  ClientDTO,
  ClientTicketDTO,
  TaskStatus,
  Priority,
  TaskType,
  TicketType,
  Severity,
  TicketVisibility,
} from '@/lib/types';
import dynamic from 'next/dynamic';
import { ToastMessage, ToastViewport } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/overlays';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

const TaskDetailModal = dynamic(
  () =>
    import('@/components/TaskDetailModal').then((m) => m.TaskDetailModal),
  { ssr: false }
);

const ProjectFormModal = dynamic(
  () =>
    import('@/components/ProjectFormModal').then((m) => m.ProjectFormModal),
  { ssr: false }
);

export type ThemePreference = 'light' | 'dark' | 'system';

interface CreateTaskPayload {
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: Priority;
  type: TaskType;
  projectId?: string;
  milestoneId?: string | null;
  assignee?: string | null;
  labels?: string[];
  startDate?: string | null;
  dueDate?: string | null;
  subtasks?: string[];
  pushToGitHub?: boolean;
}

interface WorkspaceContextValue {
  tasks: TaskDTO[];
  projects: ProjectDTO[];
  accounts: GitHubAccountDTO[];
  clients: ClientDTO[];
  tickets: ClientTicketDTO[];
  loading: boolean;
  error: string | null;
  syncingAll: boolean;
  syncingProjectIds: Record<string, boolean>;
  syncErrors: Record<string, string>;
  lastSyncedAt: string | null;

  selectedTask: TaskDTO | null;
  setSelectedTask: (task: TaskDTO | null) => void;
  openCreateTaskModal: (presetProjectId?: string, presetStatus?: TaskStatus) => void;
  openCreateProjectModal: () => void;
  openEditProjectModal: (project: ProjectDTO) => void;
  openCreateRequestModal: () => void;

  theme: ThemePreference;
  setTheme: (next: ThemePreference) => void;

  showToast: (message: string, variant?: ToastMessage['variant']) => void;
  refreshAll: () => Promise<void>;
  moveTask: (taskId: string, newStatus: TaskStatus, newOrder: number) => Promise<void>;
  quickCreateTask: (status: TaskStatus, title: string, projectId?: string) => Promise<void>;
  createFullTask: (payload: CreateTaskPayload) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string, completed: boolean) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<void>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  pushTaskToGitHub: (taskId: string) => Promise<void>;
  syncProjectRepo: (projectId: string) => Promise<void>;
  syncAllRepos: () => Promise<void>;
  shiftTaskDates: (taskId: string, startDate: string, dueDate: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}

function applyThemeToDocument(pref: ThemePreference) {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  let useDark = false;
  if (pref === 'dark') {
    useDark = true;
  } else if (pref === 'system') {
    useDark =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  if (useDark) {
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    if (meta) meta.setAttribute('content', 'dark');
  } else {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    if (meta) meta.setAttribute('content', 'light');
  }
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [tasks, setTasks] = useState<TaskDTO[]>([]);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [accounts, setAccounts] = useState<GitHubAccountDTO[]>([]);
  const [clients, setClients] = useState<ClientDTO[]>([]);
  const [tickets, setTickets] = useState<ClientTicketDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingProjectIds, setSyncingProjectIds] = useState<
    Record<string, boolean>
  >({});
  const [syncErrors, setSyncErrors] = useState<Record<string, string>>({});
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [selectedTask, setSelectedTask] = useState<TaskDTO | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showProjectFormModal, setShowProjectFormModal] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectDTO | null>(null);
  const [showCreateRequestModal, setShowCreateRequestModal] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [theme, setThemeState] = useState<ThemePreference>('light');

  // Create Task Modal form state
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newStatus, setNewStatus] = useState<TaskStatus>('TODO');
  const [newPriority, setNewPriority] = useState<Priority>('HIGH');
  const [newType, setNewType] = useState<TaskType>('TASK');
  const [newProjectId, setNewProjectId] = useState('');
  const [newMilestoneId, setNewMilestoneId] = useState('');
  const [newAssignee, setNewAssignee] = useState('');
  const [newLabelsText, setNewLabelsText] = useState('');
  const [newStartDate, setNewStartDate] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newSubtasksText, setNewSubtasksText] = useState('');
  const [pushNewToGh, setPushNewToGh] = useState(true);
  const [creatingTask, setCreatingTask] = useState(false);
  const creatingTaskRef = useRef(false);

  // Create Department Request Modal form state
  const [reqDeptId, setReqDeptId] = useState('');
  const [reqProjectId, setReqProjectId] = useState('');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqType, setReqType] = useState<TicketType>('BUG');
  const [reqSeverity, setReqSeverity] = useState<Severity>('NORMAL');
  const [reqVisibility, setReqVisibility] =
    useState<TicketVisibility>('DEPARTMENT');
  const [savingReq, setSavingReq] = useState(false);
  const savingReqRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('devflow-theme') as ThemePreference | null;
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setThemeState(saved);
        applyThemeToDocument(saved);
      } else {
        applyThemeToDocument('light');
      }
    } catch {
      applyThemeToDocument('light');
    }
  }, []);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    applyThemeToDocument(next);
    try {
      if (next === 'light') {
        localStorage.removeItem('devflow-theme');
      } else {
        localStorage.setItem('devflow-theme', next);
      }
    } catch {
      // ignore storage failure
    }
  }, []);

  // Listen to OS color-scheme changes if theme === 'system'
  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeToDocument('system');
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [theme]);

  const showToast = useCallback(
    (message: string, variant: ToastMessage['variant'] = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const [tasksRes, projRes, accRes, cliRes, tickRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch('/api/projects'),
        fetch('/api/github/accounts'),
        fetch('/api/clients'),
        fetch('/api/portal/tickets'),
      ]);

      if (!tasksRes.ok || !projRes.ok) {
        throw new Error('Failed to load workspace resources from local server.');
      }

      const [tasksData, projData, accData, cliData, tickData] =
        await Promise.all([
          tasksRes.json(),
          projRes.json(),
          accRes.json(),
          cliRes.json(),
          tickRes.json(),
        ]);

      if (tasksData.tasks) setTasks(tasksData.tasks);
      if (projData.projects) {
        setProjects(projData.projects);
        setNewProjectId((prev) => prev || projData.projects[0]?.id || '');
      }
      if (accData.accounts) setAccounts(accData.accounts);
      if (cliData.clients) setClients(cliData.clients);
      if (tickData.tickets) setTickets(tickData.tickets);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to fetch workspace data.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Periodically refresh local UI state while tab is visible to surface server-side 24/7 GitHub sync updates
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshAll();
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [refreshAll]);

  const moveTask = useCallback(
    async (taskId: string, newStatusVal: TaskStatus, newOrderVal: number) => {
      let snapshot: TaskDTO[] = [];
      setTasks((prev) => {
        snapshot = prev;
        return prev.map((t) =>
          t.id === taskId
            ? { ...t, status: newStatusVal, order: newOrderVal }
            : t
        );
      });

      try {
        const res = await fetch('/api/tasks', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: taskId,
            status: newStatusVal,
            order: newOrderVal,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.task) {
          setTasks(snapshot);
          showToast(data.error || 'Failed to persist task status change', 'error');
          return;
        }
        setTasks((prev) => prev.map((t) => (t.id === taskId ? data.task : t)));
        if (data.task.originTicket) {
          refreshAll();
        }
      } catch {
        setTasks(snapshot);
        showToast('Network error while updating task status', 'error');
      }
    },
    [refreshAll, showToast]
  );

  const ensureTargetProjectId = useCallback(
    async (preferredProjectId?: string): Promise<string> => {
      if (preferredProjectId) return preferredProjectId;
      if (projects[0]?.id) return projects[0].id;

      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'General',
          description: 'Default workspace project for quick tasks',
          color: '#4F46E5',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.project?.id) {
        throw new Error(data.error || 'Failed to create default project');
      }
      setProjects((prev) =>
        prev.some((p) => p.id === data.project.id)
          ? prev
          : [...prev, data.project]
      );
      return data.project.id;
    },
    [projects]
  );

  const quickCreateTask = useCallback(
    async (status: TaskStatus, title: string, projectId?: string) => {
      const bootstrappedDefault = !projectId && projects.length === 0;
      const targetProjectId = await ensureTargetProjectId(projectId);

      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          status,
          projectId: targetProjectId,
          priority: 'MEDIUM',
          type: 'TASK',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.task) {
        const msg = data.error || 'Failed to create card';
        showToast(msg, 'error');
        throw new Error(msg);
      }
      setTasks((prev) => [...prev, data.task]);
      showToast(
        bootstrappedDefault
          ? `Created "General" project & card "${title}"`
          : `Created card "${title}"`,
        'success'
      );
    },
    [ensureTargetProjectId, projects.length, showToast]
  );

  const createFullTask = useCallback(
    async (payload: CreateTaskPayload) => {
      const targetProjectId = await ensureTargetProjectId(payload.projectId);
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: payload.title,
          description: payload.description || null,
          status: payload.status,
          priority: payload.priority,
          type: payload.type,
          projectId: targetProjectId,
          milestoneId: payload.milestoneId || null,
          assignee: payload.assignee?.trim() || null,
          labels: payload.labels || [],
          startDate: payload.startDate || null,
          dueDate: payload.dueDate || null,
          subtasks: payload.subtasks || [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.task) {
        const msg = data.error || 'Failed to create task';
        showToast(msg, 'error');
        throw new Error(msg);
      }
      if (payload.pushToGitHub && data.task.project?.githubRepo) {
        await fetch('/api/github/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'PUSH_TASK',
            taskId: data.task.id,
          }),
        });
      }
      await refreshAll();
      showToast('Task created successfully', 'success');
    },
    [ensureTargetProjectId, refreshAll, showToast]
  );

  const toggleSubtask = useCallback(
    async (taskId: string, subtaskId: string, completed: boolean) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((st) =>
                  st.id === subtaskId ? { ...st, completed } : st
                ),
              }
            : t
        )
      );
      setSelectedTask((prev) =>
        prev && prev.id === taskId
          ? {
              ...prev,
              subtasks: prev.subtasks.map((st) =>
                st.id === subtaskId ? { ...st, completed } : st
              ),
            }
          : prev
      );

      await fetch('/api/subtasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: subtaskId, completed }),
      });
    },
    []
  );

  const addSubtask = useCallback(async (taskId: string, title: string) => {
    const res = await fetch('/api/subtasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId, title }),
    });
    const data = await res.json();
    if (data.subtask) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: [...t.subtasks, data.subtask] }
            : t
        )
      );
      setSelectedTask((prev) =>
        prev && prev.id === taskId
          ? { ...prev, subtasks: [...prev.subtasks, data.subtask] }
          : prev
      );
    }
  }, []);

  const deleteSubtask = useCallback(async (taskId: string, subtaskId: string) => {
    await fetch(`/api/subtasks?id=${encodeURIComponent(subtaskId)}`, {
      method: 'DELETE',
    });
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.filter((st) => st.id !== subtaskId),
            }
          : t
      )
    );
    setSelectedTask((prev) =>
      prev && prev.id === taskId
        ? {
            ...prev,
            subtasks: prev.subtasks.filter((st) => st.id !== subtaskId),
          }
        : prev
    );
  }, []);

  const pushTaskToGitHub = useCallback(
    async (taskId: string) => {
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'PUSH_TASK', taskId }),
      });
      const data = await res.json();
      if (data.ok) {
        await refreshAll();
        if (data.result) {
          setSelectedTask((prev) =>
            prev && prev.id === taskId
              ? {
                  ...prev,
                  githubIssueNumber: data.result.githubIssueNumber,
                  githubIssueUrl: data.result.githubIssueUrl,
                  githubSyncStatus: data.result.githubSyncStatus,
                }
              : prev
          );
          showToast(
            `Pushed task to GitHub Issue #${data.result.githubIssueNumber}`,
            'success'
          );
        }
      }
    },
    [refreshAll, showToast]
  );

  const syncProjectRepo = useCallback(
    async (projectId: string) => {
      setSyncingProjectIds((prev) => ({ ...prev, [projectId]: true }));
      setSyncErrors((prev) => {
        const next = { ...prev };
        delete next[projectId];
        return next;
      });

      try {
        const res = await fetch('/api/github/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId }),
        });
        const data = await res.json();
        if (!res.ok) {
          const msg = data.error || 'Repository synchronization failed';
          setSyncErrors((prev) => ({ ...prev, [projectId]: msg }));
          showToast(msg, 'error');
          return;
        }
        await refreshAll();
        setLastSyncedAt(new Date().toISOString());
        if (data.reports?.[0]?.message) {
          showToast(data.reports[0].message, 'success');
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Network error during sync';
        setSyncErrors((prev) => ({ ...prev, [projectId]: msg }));
        showToast(msg, 'error');
      } finally {
        setSyncingProjectIds((prev) => ({ ...prev, [projectId]: false }));
      }
    },
    [refreshAll, showToast]
  );

  const syncAllRepos = useCallback(async () => {
    setSyncingAll(true);
    try {
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Bulk GitHub sync failed', 'error');
        return;
      }
      await refreshAll();
      setLastSyncedAt(new Date().toISOString());
      if (Array.isArray(data.reports)) {
        const nextErrors: Record<string, string> = {};
        let failCount = 0;
        for (const rep of data.reports) {
          if (
            rep.accountLabel === null &&
            typeof rep.repo === 'string' &&
            rep.repo.includes('/')
          ) {
            nextErrors[rep.projectId] = rep.message || 'Sync failed';
            failCount++;
          }
        }
        setSyncErrors(nextErrors);
        showToast(
          failCount > 0
            ? `Synced ${data.reports.length - failCount} repos (${failCount} failed)`
            : `Synced ${data.reports.length} repositories across ${accounts.length} GitHub accounts`,
          failCount > 0 ? 'info' : 'success'
        );
      }
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Bulk GitHub sync failed',
        'error'
      );
    } finally {
      setSyncingAll(false);
    }
  }, [accounts.length, refreshAll, showToast]);

  const shiftTaskDates = useCallback(
    async (taskId: string, startDate: string, dueDate: string) => {
      const res = await fetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: taskId, startDate, dueDate }),
      });
      if (!res.ok) {
        showToast('Failed to shift task schedule', 'error');
        return;
      }
      await refreshAll();
    },
    [refreshAll, showToast]
  );

  const openCreateTaskModal = useCallback(
    (presetProjectId?: string, presetStatus?: TaskStatus) => {
      if (presetProjectId) {
        setNewProjectId(presetProjectId);
        setNewMilestoneId('');
      } else if (!newProjectId && projects[0]) {
        setNewProjectId(projects[0].id);
      }
      if (presetStatus) setNewStatus(presetStatus);
      setShowCreateModal(true);
    },
    [newProjectId, projects]
  );

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingTaskRef.current || !newTitle.trim()) return;
    const targetProjectId = newProjectId || projects[0]?.id;

    creatingTaskRef.current = true;
    setCreatingTask(true);

    const subtasksList = newSubtasksText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedLabels = newLabelsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      await createFullTask({
        title: newTitle.trim(),
        description: newDesc.trim() || null,
        status: newStatus,
        priority: newPriority,
        type: newType,
        projectId: targetProjectId,
        milestoneId: newMilestoneId || null,
        assignee: newAssignee.trim() || null,
        labels: parsedLabels,
        startDate: newStartDate || null,
        dueDate: newDueDate || null,
        subtasks: subtasksList,
        pushToGitHub: pushNewToGh,
      });

      setNewTitle('');
      setNewDesc('');
      setNewMilestoneId('');
      setNewLabelsText('');
      setNewSubtasksText('');
      setShowCreateModal(false);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : 'Unable to create task',
        'error'
      );
    } finally {
      creatingTaskRef.current = false;
      setCreatingTask(false);
    }
  };

  const openCreateProjectModal = useCallback(() => {
    setEditingProject(null);
    setShowProjectFormModal(true);
  }, []);

  const openEditProjectModal = useCallback((project: ProjectDTO) => {
    setEditingProject(project);
    setShowProjectFormModal(true);
  }, []);

  const openCreateRequestModal = useCallback(() => {
    setReqDeptId((prev) => prev || clients[0]?.id || '');
    setReqProjectId((prev) => prev || projects[0]?.id || '');
    setShowCreateRequestModal(true);
  }, [clients, projects]);

  const handleCreateRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingReqRef.current) return;
    const deptId = reqDeptId || clients[0]?.id;
    const targetProject = reqProjectId || projects[0]?.id;
    if (!deptId || !targetProject || !reqTitle.trim() || !reqDesc.trim()) return;
    savingReqRef.current = true;
    setSavingReq(true);
    try {
      const res = await fetch('/api/portal/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: deptId,
          projectId: targetProject,
          title: reqTitle.trim(),
          description: reqDesc.trim(),
          type: reqType,
          severity: reqSeverity,
          visibility: reqVisibility,
          attachments: [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ticket) {
        showToast(data.error || 'Failed to submit department request', 'error');
        return;
      }
      setReqTitle('');
      setReqDesc('');
      setReqVisibility('DEPARTMENT');
      setShowCreateRequestModal(false);
      await refreshAll();
      showToast(
        `Department request #${data.ticket.ticketNumber} submitted`,
        'success'
      );
    } finally {
      savingReqRef.current = false;
      setSavingReq(false);
    }
  };

  const knownAssignees = Array.from(
    new Set(
      tasks
        .map((t) => t.assignee)
        .filter((a): a is string => Boolean(a && a.trim()))
        .map((s) => s.trim())
    )
  ).filter(Boolean);

  const createTaskProject =
    projects.find((p) => p.id === (newProjectId || projects[0]?.id)) || null;
  const createTaskMilestones = createTaskProject?.milestones || [];

  return (
    <WorkspaceContext.Provider
      value={{
        tasks,
        projects,
        accounts,
        clients,
        tickets,
        loading,
        error,
        syncingAll,
        syncingProjectIds,
        syncErrors,
        lastSyncedAt,
        selectedTask,
        setSelectedTask,
        openCreateTaskModal,
        openCreateProjectModal,
        openEditProjectModal,
        openCreateRequestModal,
        theme,
        setTheme,
        showToast,
        refreshAll,
        moveTask,
        quickCreateTask,
        createFullTask,
        toggleSubtask,
        addSubtask,
        deleteSubtask,
        pushTaskToGitHub,
        syncProjectRepo,
        syncAllRepos,
        shiftTaskDates,
      }}
    >
      {children}

      {/* Global Task Detail Modal */}
      {selectedTask && (
        <TaskDetailModal
          task={selectedTask}
          projects={projects}
          knownAssignees={knownAssignees}
          originTicketFull={
            selectedTask.originTicket
              ? tickets.find((tk) => tk.id === selectedTask.originTicket?.id) ||
                null
              : null
          }
          onClose={() => setSelectedTask(null)}
          onTaskUpdated={(updated) => {
            setTasks((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t))
            );
            refreshAll();
            showToast('Task updated', 'success');
          }}
          onTaskDeleted={async (taskId) => {
            await fetch(`/api/tasks?id=${encodeURIComponent(taskId)}`, {
              method: 'DELETE',
            });
            setTasks((prev) => prev.filter((t) => t.id !== taskId));
            showToast('Task deleted', 'info');
          }}
          onSubtaskToggled={toggleSubtask}
          onSubtaskAdded={addSubtask}
          onSubtaskDeleted={deleteSubtask}
          onPushToGitHub={pushTaskToGitHub}
        />
      )}

      {/* Global Create Task / Bug Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Task or Bug Report"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-create-title"
              className="text-xs font-medium text-text-primary"
            >
              Title <span aria-hidden="true">*</span>
            </label>
            <Input
              id="global-create-title"
              name="title"
              required
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Fix memory leak in WebSocket worker"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-project"
                className="text-xs font-medium text-text-primary"
              >
                Project / Repository <span aria-hidden="true">*</span>
              </label>
              <Select
                id="global-create-project"
                name="projectId"
                value={newProjectId || projects[0]?.id || ''}
                onChange={(e) => {
                  setNewProjectId(e.target.value);
                  setNewMilestoneId('');
                }}
              >
                {projects.length === 0 ? (
                  <option value="">General</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.githubRepo || 'Local'})
                    </option>
                  ))
                )}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-milestone"
                className="text-xs font-medium text-text-primary"
              >
                Milestone
              </label>
              <Select
                id="global-create-milestone"
                name="milestoneId"
                value={newMilestoneId}
                onChange={(e) => setNewMilestoneId(e.target.value)}
              >
                <option value="">No milestone assigned</option>
                {createTaskMilestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-status"
                className="text-xs font-medium text-text-primary"
              >
                Status
              </label>
              <Select
                id="global-create-status"
                name="status"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskStatus)}
              >
                <option value="BACKLOG">Backlog</option>
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="CODE_REVIEW">Code Review</option>
                <option value="CLIENT_QA">Client QA</option>
                <option value="DONE">Done</option>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-priority"
                className="text-xs font-medium text-text-primary"
              >
                Priority
              </label>
              <Select
                id="global-create-priority"
                name="priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as Priority)}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-type"
                className="text-xs font-medium text-text-primary"
              >
                Type
              </label>
              <Select
                id="global-create-type"
                name="type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as TaskType)}
              >
                <option value="TASK">Engineering Task</option>
                <option value="BUG">Bug</option>
                <option value="FEATURE">Feature</option>
                <option value="CHORE">Infra / Chore</option>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-assignee"
                className="text-xs font-medium text-text-primary"
              >
                Assignee
              </label>
              <Input
                id="global-create-assignee"
                name="assignee"
                list="global-assignee-suggestions"
                value={newAssignee}
                onChange={(e) => setNewAssignee(e.target.value)}
                placeholder="e.g., Engineering Lead"
              />
              <datalist id="global-assignee-suggestions">
                {knownAssignees.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-start"
                className="text-xs font-medium text-text-primary"
              >
                Start Date
              </label>
              <Input
                id="global-create-start"
                name="startDate"
                type="date"
                value={newStartDate}
                onChange={(e) => setNewStartDate(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-create-due"
                className="text-xs font-medium text-text-primary"
              >
                Target Due Date
              </label>
              <Input
                id="global-create-due"
                name="dueDate"
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-create-labels"
              className="text-xs font-medium text-text-primary"
            >
              Labels (comma separated)
            </label>
            <Input
              id="global-create-labels"
              name="labels"
              value={newLabelsText}
              onChange={(e) => setNewLabelsText(e.target.value)}
              placeholder="backend, bug, pwa"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-create-desc"
              className="text-xs font-medium text-text-primary"
            >
              Description
            </label>
            <Textarea
              id="global-create-desc"
              name="description"
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Technical details or acceptance criteria..."
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-create-subtasks"
              className="text-xs font-medium text-text-primary"
            >
              Initial Subtasks (One per line)
            </label>
            <Textarea
              id="global-create-subtasks"
              name="subtasks"
              rows={2}
              value={newSubtasksText}
              onChange={(e) => setNewSubtasksText(e.target.value)}
              placeholder={'Write unit test\nUpdate API handler'}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              id="global-create-push-gh"
              type="checkbox"
              checked={pushNewToGh}
              onChange={(e) => setPushNewToGh(e.target.checked)}
              className="w-4 h-4 rounded accent-primary cursor-pointer"
            />
            <label
              htmlFor="global-create-push-gh"
              className="text-xs text-text-secondary cursor-pointer"
            >
              Automatically push issue to GitHub repo via linked account PAT
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={creatingTask}
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={creatingTask}
            >
              {creatingTask ? 'Creating...' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Global Create / Edit Project Modal */}
      {showProjectFormModal && (
        <ProjectFormModal
          open={showProjectFormModal}
          onClose={() => {
            setShowProjectFormModal(false);
            setEditingProject(null);
          }}
          project={editingProject}
          accounts={accounts}
          clients={clients}
          onSaved={async (_proj, isEdit) => {
            await refreshAll();
            showToast(
              isEdit ? 'Project updated successfully' : 'Project created',
              'success'
            );
          }}
        />
      )}

      {/* Global Create Department Request Modal */}
      <Modal
        open={showCreateRequestModal}
        onClose={() => setShowCreateRequestModal(false)}
        title="New Department Request"
      >
        <form onSubmit={handleCreateRequestSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-req-dept"
                className="text-xs font-medium text-text-primary"
              >
                Requesting Department <span aria-hidden="true">*</span>
              </label>
              <Select
                id="global-req-dept"
                value={reqDeptId || clients[0]?.id || ''}
                onChange={(e) => setReqDeptId(e.target.value)}
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company || c.name} ({c.name})
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-req-project"
                className="text-xs font-medium text-text-primary"
              >
                Target Project <span aria-hidden="true">*</span>
              </label>
              <Select
                id="global-req-project"
                value={reqProjectId || projects[0]?.id || ''}
                onChange={(e) => setReqProjectId(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-req-type"
                className="text-xs font-medium text-text-primary"
              >
                Request Type
              </label>
              <Select
                id="global-req-type"
                value={reqType}
                onChange={(e) => setReqType(e.target.value as TicketType)}
              >
                <option value="BUG">Bug Report</option>
                <option value="FEATURE_REQUEST">Feature Request</option>
                <option value="CHANGE_REQUEST">Change Request</option>
                <option value="GENERAL_INQUIRY">General Inquiry</option>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="global-req-sev"
                className="text-xs font-medium text-text-primary"
              >
                Severity
              </label>
              <Select
                id="global-req-sev"
                value={reqSeverity}
                onChange={(e) => setReqSeverity(e.target.value as Severity)}
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="BLOCKER">Blocker</option>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-req-vis"
              className="text-xs font-medium text-text-primary"
            >
              Visibility Scope
            </label>
            <Select
              id="global-req-vis"
              value={reqVisibility}
              onChange={(e) =>
                setReqVisibility(e.target.value as TicketVisibility)
              }
            >
              <option value="DEPARTMENT">
                Department-Scoped Only (Default)
              </option>
              <option value="SHARED">Shared Across LAN Departments</option>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-req-title"
              className="text-xs font-medium text-text-primary"
            >
              Summary <span aria-hidden="true">*</span>
            </label>
            <Input
              id="global-req-title"
              required
              autoFocus
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="Short summary of the department issue or request..."
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="global-req-desc"
              className="text-xs font-medium text-text-primary"
            >
              Details & Steps <span aria-hidden="true">*</span>
            </label>
            <Textarea
              id="global-req-desc"
              rows={3}
              required
              value={reqDesc}
              onChange={(e) => setReqDesc(e.target.value)}
              placeholder="Describe impact, reproduction steps, or requirements..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowCreateRequestModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={savingReq}
            >
              {savingReq ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Modal>

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </WorkspaceContext.Provider>
  );
}
