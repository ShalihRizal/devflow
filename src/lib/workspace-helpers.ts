import { MilestoneDTO, ProjectDTO, TaskDTO } from './types';

export type ProjectHealthTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

export interface ProjectHealthSummary {
  totalTasks: number;
  completedTasks: number;
  openTasks: number;
  inProgressTasks: number;
  overdueTasks: number;
  openBugs: number;
  completionPct: number;
  milestonesTotal: number;
  milestonesCompleted: number;
  nextMilestone: MilestoneDTO | null;
  lastActivityAt: string | null;
  statusLabel: string;
  statusTone: ProjectHealthTone;
  statusReason: string;
}

export type RepoSyncState =
  | 'SYNCING'
  | 'FAILED'
  | 'SYNCED'
  | 'NEVER_SYNCED'
  | 'LOCAL_ONLY';

export interface RepoSyncMeta {
  state: RepoSyncState;
  label: string;
  tone: ProjectHealthTone;
  detail: string;
}

export function isTaskOverdue(
  task: Pick<TaskDTO, 'status' | 'dueDate'>,
  nowMs = Date.now()
): boolean {
  if (task.status === 'DONE' || !task.dueDate) return false;
  const dueEnd = new Date(task.dueDate);
  dueEnd.setHours(23, 59, 59, 999);
  return dueEnd.getTime() < nowMs;
}

export function isMilestoneOverdue(
  milestone: Pick<MilestoneDTO, 'status' | 'dueDate'>,
  nowMs = Date.now()
): boolean {
  if (milestone.status === 'COMPLETED' || !milestone.dueDate) return false;
  const dueEnd = new Date(milestone.dueDate);
  dueEnd.setHours(23, 59, 59, 999);
  return dueEnd.getTime() < nowMs;
}

/**
 * Derives project progress, deadline risk, and activity timestamps strictly
 * from recorded tasks, milestones, and GitHub sync metadata.
 */
export function getProjectHealth(
  project: ProjectDTO,
  allTasks: TaskDTO[],
  nowMs = Date.now()
): ProjectHealthSummary {
  const projectTasks = allTasks.filter((t) => t.projectId === project.id);
  const totalTasks = projectTasks.length;
  const completedTasks = projectTasks.filter((t) => t.status === 'DONE').length;
  const openTasks = totalTasks - completedTasks;
  const inProgressTasks = projectTasks.filter(
    (t) => t.status === 'IN_PROGRESS' || t.status === 'CODE_REVIEW' || t.status === 'CLIENT_QA'
  ).length;
  const overdueTasks = projectTasks.filter((t) =>
    isTaskOverdue(t, nowMs)
  ).length;
  const openBugs = projectTasks.filter(
    (t) => t.type === 'BUG' && t.status !== 'DONE'
  ).length;
  const completionPct =
    totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const milestones = project.milestones || [];
  const milestonesTotal = milestones.length;
  const milestonesCompleted = milestones.filter(
    (m) => m.status === 'COMPLETED'
  ).length;
  const nextMilestone =
    [...milestones]
      .filter((m) => m.status !== 'COMPLETED')
      .sort((a, b) => {
        const aTime = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        const bTime = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
        return aTime - bTime;
      })[0] ?? null;

  const timestamps: number[] = [];
  for (const t of projectTasks) {
    if (t.updatedAt) timestamps.push(new Date(t.updatedAt).getTime());
  }
  if (project.lastSyncedAt) {
    timestamps.push(new Date(project.lastSyncedAt).getTime());
  }
  const latestMs =
    timestamps.length > 0 ? Math.max(...timestamps.filter((n) => !Number.isNaN(n))) : null;
  const lastActivityAt = latestMs ? new Date(latestMs).toISOString() : null;

  let statusLabel = 'Unstarted';
  let statusTone: ProjectHealthTone = 'neutral';
  let statusReason = 'No tasks logged yet';

  if (totalTasks === 0) {
    statusLabel = 'Unstarted';
    statusTone = 'neutral';
    statusReason = 'No tasks logged';
  } else if (overdueTasks > 0) {
    statusLabel = 'Needs Attention';
    statusTone = 'danger';
    statusReason = `${overdueTasks} overdue ${overdueTasks === 1 ? 'task' : 'tasks'}`;
  } else if (completedTasks === totalTasks) {
    statusLabel = 'Completed';
    statusTone = 'success';
    statusReason = 'All tasks done';
  } else if (inProgressTasks > 0 || openBugs > 0) {
    statusLabel = 'Active';
    statusTone = 'info';
    statusReason =
      openBugs > 0
        ? `${inProgressTasks} in flight · ${openBugs} open ${openBugs === 1 ? 'bug' : 'bugs'}`
        : `${inProgressTasks} in flight`;
  } else {
    statusLabel = 'Planned';
    statusTone = 'neutral';
    statusReason = `${openTasks} queued`;
  }

  return {
    totalTasks,
    completedTasks,
    openTasks,
    inProgressTasks,
    overdueTasks,
    openBugs,
    completionPct,
    milestonesTotal,
    milestonesCompleted,
    nextMilestone,
    lastActivityAt,
    statusLabel,
    statusTone,
    statusReason,
  };
}

export function getRepoSyncMeta(
  project: ProjectDTO,
  options?: { syncing?: boolean; error?: string | null }
): RepoSyncMeta {
  if (options?.syncing) {
    return {
      state: 'SYNCING',
      label: 'Syncing...',
      tone: 'info',
      detail: 'Synchronizing repository with GitHub API...',
    };
  }
  if (options?.error) {
    return {
      state: 'FAILED',
      label: 'Sync Failed',
      tone: 'danger',
      detail: options.error,
    };
  }
  if (!project.githubRepo) {
    return {
      state: 'LOCAL_ONLY',
      label: 'Local Only',
      tone: 'neutral',
      detail: 'No GitHub owner/repo configured.',
    };
  }
  if (project.lastSyncedAt) {
    return {
      state: 'SYNCED',
      label: 'Synchronized',
      tone: 'success',
      detail: `Last synced ${new Date(project.lastSyncedAt).toLocaleString()}`,
    };
  }
  return {
    state: 'NEVER_SYNCED',
    label: 'Never Synced',
    tone: 'warning',
    detail: 'Repository linked; synchronization has not been run.',
  };
}

export function healthToneToBadgeVariant(
  tone: ProjectHealthTone
):
  | 'success-light'
  | 'info-light'
  | 'warning-light'
  | 'destructive-light'
  | 'secondary' {
  switch (tone) {
    case 'success':
      return 'success-light';
    case 'info':
      return 'info-light';
    case 'warning':
      return 'warning-light';
    case 'danger':
      return 'destructive-light';
    default:
      return 'secondary';
  }
}

export function getInitials(name?: string | null): string {
  if (!name || !name.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
