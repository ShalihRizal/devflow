export type TaskStatus =
  | 'BACKLOG'
  | 'TODO'
  | 'IN_PROGRESS'
  | 'CODE_REVIEW'
  | 'CLIENT_QA'
  | 'DONE';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type TaskType = 'TASK' | 'BUG' | 'FEATURE' | 'CHORE';

export type TicketType =
  | 'BUG'
  | 'FEATURE_REQUEST'
  | 'CHANGE_REQUEST'
  | 'GENERAL_INQUIRY';

export type Severity = 'LOW' | 'NORMAL' | 'HIGH' | 'BLOCKER';

export type TicketStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'NEEDS_INFO'
  | 'IN_PROGRESS'
  | 'READY_FOR_QA'
  | 'RESOLVED'
  | 'REJECTED'
  | 'CLOSED';

export type TicketVisibility = 'DEPARTMENT' | 'SHARED';

export type TicketUpdateKind =
  | 'DEPARTMENT_UPDATE'
  | 'INTERNAL_NOTE'
  | 'CLARIFICATION_REQUEST'
  | 'DECISION'
  | 'SYSTEM';

export type TicketUpdateVisibility = 'DEPARTMENT_VISIBLE' | 'INTERNAL_ONLY';

export interface TicketUpdateDTO {
  id: string;
  ticketId: string;
  authorName: string;
  kind: TicketUpdateKind | string;
  visibility: TicketUpdateVisibility | string;
  message: string;
  createdAt: string;
}

export interface SubtaskDTO {
  id: string;
  title: string;
  completed: boolean;
  order: number;
  taskId: string;
}

export interface GitHubAccountDTO {
  id: string;
  label: string;
  username: string;
  tokenMasked: string;
  avatarUrl: string | null;
  lastSyncAt: string | null;
  projectCount?: number;
}

export interface ClientDTO {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  accessKey: string;
  createdAt: string;
  projects?: {
    id: string;
    name: string;
    color: string;
    githubRepo: string | null;
  }[];
  _count?: {
    tickets: number;
  };
}

export interface MilestoneDTO {
  id: string;
  title: string;
  description: string | null;
  startDate: string | null;
  dueDate: string | null;
  status: string;
  projectId: string;
}

export interface ProjectDTO {
  id: string;
  name: string;
  description: string | null;
  color: string;
  githubRepo: string | null;
  lastSyncedAt: string | null;
  githubAccountId: string | null;
  githubAccount?: {
    id: string;
    label: string;
    username: string;
    avatarUrl: string | null;
  } | null;
  clientId: string | null;
  client?: ClientDTO | null;
  milestones?: MilestoneDTO[];
}

export interface TaskDTO {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  type: TaskType;
  order: number;
  assignee: string | null;
  labels: string[];
  githubIssueNumber: number | null;
  githubIssueUrl: string | null;
  githubPrUrl: string | null;
  githubSyncStatus: string | null;
  projectId: string;
  project?: ProjectDTO;
  milestoneId: string | null;
  milestone?: MilestoneDTO | null;
  subtasks: SubtaskDTO[];
  originTicket?: {
    id: string;
    ticketNumber: number;
    clientName: string;
    status: string;
  } | null;
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientTicketDTO {
  id: string;
  ticketNumber: number;
  title: string;
  description: string;
  type: TicketType;
  severity: Severity;
  status: TicketStatus;
  visibility: TicketVisibility;
  assignedEngineer: string | null;
  attachments: string[];
  devNotes: string | null;
  internalNotes?: string | null;
  decisionReason: string | null;
  updates?: TicketUpdateDTO[];
  clientId: string;
  client?: ClientDTO;
  projectId: string;
  project?: ProjectDTO;
  convertedTaskId: string | null;
  convertedTask?: {
    id: string;
    title: string;
    status: string;
    githubIssueNumber: number | null;
    githubIssueUrl: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export const KANBAN_COLUMNS: {
  id: TaskStatus;
  title: string;
  accent: string;
  badgeBg: string;
}[] = [
  {
    id: 'BACKLOG',
    title: 'Backlog',
    accent: 'border-border',
    badgeBg: 'bg-surface-secondary text-text-secondary border border-border',
  },
  {
    id: 'TODO',
    title: 'To Do',
    accent: 'border-info/40',
    badgeBg: 'bg-info-soft text-info border border-info/25',
  },
  {
    id: 'IN_PROGRESS',
    title: 'In Progress',
    accent: 'border-primary/40',
    badgeBg: 'bg-primary-soft text-primary border border-primary/25',
  },
  {
    id: 'CODE_REVIEW',
    title: 'Code Review / PR',
    accent: 'border-purple-500/40',
    badgeBg: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/25',
  },
  {
    id: 'CLIENT_QA',
    title: 'Client QA / Sign-off',
    accent: 'border-warning/40',
    badgeBg: 'bg-warning-soft text-warning border border-warning/25',
  },
  {
    id: 'DONE',
    title: 'Done',
    accent: 'border-success/40',
    badgeBg: 'bg-success-soft text-success border border-success/25',
  },
];
