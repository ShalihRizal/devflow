'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  TaskDTO,
  ProjectDTO,
  KANBAN_COLUMNS,
  TaskStatus,
  Priority,
} from '@/lib/types';
import { getInitials, isTaskOverdue } from '@/lib/workspace-helpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import {
  Bug,
  Sparkles,
  CheckSquare,
  Wrench,
  FileCode2,
  GitBranch,
  ExternalLink,
  Calendar,
  Plus,
  GripVertical,
  ChevronDown,
  ChevronRight,
  Building2,
  GitPullRequest,
} from 'lucide-react';
import { format } from 'date-fns';

export type SwimlaneMode = 'NONE' | 'PROJECT' | 'ACCOUNT' | 'CLIENT' | 'PRIORITY';

interface KanbanBoardProps {
  tasks: TaskDTO[];
  projects: ProjectDTO[];
  swimlane: SwimlaneMode;
  defaultProjectId?: string;
  onTaskMove: (
    taskId: string,
    newStatus: TaskStatus,
    newOrder: number
  ) => Promise<void>;
  onSelectTask: (task: TaskDTO) => void;
  onQuickCreateTask: (
    status: TaskStatus,
    title: string,
    projectId?: string
  ) => Promise<void>;
  onSubtaskToggled: (
    taskId: string,
    subtaskId: string,
    completed: boolean
  ) => Promise<void>;
  onSubtaskAdded: (taskId: string, title: string) => Promise<void>;
}

function TaskTypePill({ type }: { type: TaskDTO['type'] }) {
  switch (type) {
    case 'BUG':
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-danger">
          <Bug className="w-3 h-3 text-danger" aria-hidden="true" />
          Bug
        </span>
      );
    case 'FEATURE':
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
          <Sparkles className="w-3 h-3 text-primary" aria-hidden="true" />
          Feature
        </span>
      );
    case 'CHORE':
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-secondary">
          <Wrench className="w-3 h-3 text-text-secondary" aria-hidden="true" />
          Infra
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
          <FileCode2 className="w-3 h-3 text-success" aria-hidden="true" />
          Task
        </span>
      );
  }
}

interface SortableCardProps {
  task: TaskDTO;
  onSelect: (task: TaskDTO) => void;
  onSubtaskToggled: (
    taskId: string,
    subtaskId: string,
    completed: boolean
  ) => void;
  onSubtaskAdded: (taskId: string, title: string) => Promise<void>;
}

function SortableTaskCard({
  task,
  onSelect,
  onSubtaskToggled,
  onSubtaskAdded,
}: SortableCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'TASK',
      task,
    },
  });

  const [expandSubtasks, setExpandSubtasks] = useState(false);
  const [quickSubtask, setQuickSubtask] = useState('');

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const completedCount = task.subtasks.filter((s) => s.completed).length;
  const totalSubtasks = task.subtasks.length;
  const pct =
    totalSubtasks > 0 ? Math.round((completedCount / totalSubtasks) * 100) : 0;

  const dueDateObj = task.dueDate ? new Date(task.dueDate) : null;
  const overdue = isTaskOverdue(task);

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest('[data-dnd-handle]')) {
      return;
    }
    const pointerDown = listeners?.onPointerDown as
      | React.PointerEventHandler<HTMLDivElement>
      | undefined;
    pointerDown?.(e);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onPointerDown={handleCardPointerDown}
      className={`group relative rounded-lg bg-surface border transition-colors cursor-grab active:cursor-grabbing md:touch-none select-none ${
        isDragging
          ? 'opacity-35 border-primary ring-2 ring-primary/30'
          : 'border-border hover:border-border-strong shadow-xs'
      }`}
    >
      {/* Top Bar: Project & Repo Context + Priority + Dedicated Drag Handle */}
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: task.project?.color || '#4F46E5' }}
            aria-hidden="true"
          />
          <Link
            href={`/projects/${task.projectId}`}
            className="text-[11px] font-medium text-text-secondary hover:text-primary truncate"
          >
            {task.project?.name || 'Project'}
          </Link>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <PriorityIndicator priority={task.priority} compact />
          <button
            type="button"
            data-dnd-handle=""
            {...attributes}
            {...listeners}
            aria-label={`Drag handle for ${task.title}`}
            title="Drag or press Space to reorder"
            className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface-hover cursor-grab active:cursor-grabbing touch-none select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Card Body */}
      <div className="px-3 pb-2.5 space-y-2">
        <button
          type="button"
          onClick={() => {
            if (!isDragging) onSelect(task);
          }}
          className="text-left w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
        >
          <h4
            className={`text-[13px] font-semibold leading-snug tracking-tight ${
              task.status === 'DONE'
                ? 'line-through text-text-muted'
                : 'text-text-primary group-hover:text-primary transition-colors'
            }`}
          >
            {task.title}
          </h4>
        </button>

        {/* Badges Row: Category, GitHub Issue, PR, Dept Request */}
        <div className="flex flex-wrap items-center gap-1.5">
          <TaskTypePill type={task.type} />

          {task.githubIssueNumber && (
            <a
              href={task.githubIssueUrl || '#'}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-secondary text-text-secondary hover:text-primary border border-border transition-colors"
              title={
                task.project?.githubRepo
                  ? `${task.project.githubRepo} #${task.githubIssueNumber}`
                  : `Issue #${task.githubIssueNumber}`
              }
            >
              <GitBranch className="w-2.5 h-2.5 text-primary" />#
              {task.githubIssueNumber}
              <ExternalLink className="w-2.5 h-2.5 opacity-60" />
            </a>
          )}

          {task.githubPrUrl && (
            <a
              href={task.githubPrUrl}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/25 hover:underline"
            >
              <GitPullRequest className="w-2.5 h-2.5" /> PR
            </a>
          )}

          {task.originTicket && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-warning-soft text-warning border border-warning/25">
              <Building2 className="w-2.5 h-2.5" />
              Dept Req #{task.originTicket.ticketNumber}
            </span>
          )}
        </div>

        {/* Labels */}
        {task.labels && task.labels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {task.labels.slice(0, 3).map((lbl) => (
              <span
                key={lbl}
                className="text-[10px] px-1.5 py-0.5 rounded bg-surface-secondary text-text-secondary border border-border"
              >
                {lbl}
              </span>
            ))}
            {task.labels.length > 3 && (
              <span className="text-[10px] text-text-muted">
                +{task.labels.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Footer: Assignee, Subtasks & Due Date */}
        <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {task.assignee && (
              <span
                title={`Assigned to ${task.assignee}`}
                className="w-5 h-5 rounded-full bg-primary-soft text-primary text-[10px] font-semibold flex items-center justify-center shrink-0 border border-primary/20"
              >
                {getInitials(task.assignee)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setExpandSubtasks((prev) => !prev)}
              aria-expanded={expandSubtasks}
              className="inline-flex items-center gap-1 text-text-secondary hover:text-text-primary py-0.5 transition-colors"
            >
              {expandSubtasks ? (
                <ChevronDown className="w-3 h-3 text-primary" />
              ) : (
                <ChevronRight className="w-3 h-3 text-text-muted" />
              )}
              <CheckSquare className="w-3 h-3 text-primary" />
              <span className="text-[11px] font-mono">
                {completedCount}/{totalSubtasks}
              </span>
              {totalSubtasks > 0 && (
                <span className="w-8 h-1.5 bg-surface-secondary rounded-full overflow-hidden inline-block border border-border-subtle">
                  <span
                    className="block h-full bg-primary transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </span>
              )}
            </button>
          </div>

          {dueDateObj && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded font-mono ${
                overdue
                  ? 'bg-danger-soft text-danger border border-danger/25 font-semibold'
                  : 'text-text-secondary bg-surface-secondary border border-border'
              }`}
            >
              <Calendar className="w-3 h-3" aria-hidden="true" />
              {format(dueDateObj, 'MMM d')}
            </span>
          )}
        </div>

        {/* Inline Expanded Subtasks Checklist */}
        {expandSubtasks && (
          <div className="pt-2 space-y-1.5 border-t border-border-subtle">
            {task.subtasks.map((st) => {
              const cid = `card-st-${st.id}`;
              return (
                <div
                  key={st.id}
                  className="flex items-center gap-2 text-xs p-1 rounded hover:bg-surface-secondary transition-colors"
                >
                  <input
                    id={cid}
                    type="checkbox"
                    checked={st.completed}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onSubtaskToggled(task.id, st.id, e.target.checked)
                    }
                    className="w-3.5 h-3.5 rounded accent-primary cursor-pointer"
                  />
                  <label
                    htmlFor={cid}
                    className={`cursor-pointer truncate text-[11px] select-none ${
                      st.completed
                        ? 'line-through text-text-muted'
                        : 'text-text-primary'
                    }`}
                  >
                    {st.title}
                  </label>
                </div>
              );
            })}
            <div className="pt-1">
              <label htmlFor={`quick-st-${task.id}`} className="sr-only">
                Add subtask
              </label>
              <Input
                id={`quick-st-${task.id}`}
                inputSize="sm"
                type="text"
                value={quickSubtask}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setQuickSubtask(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!quickSubtask.trim()) return;
                    const val = quickSubtask.trim();
                    setQuickSubtask('');
                    await onSubtaskAdded(task.id, val);
                  }
                }}
                placeholder="+ Add step & press Enter..."
                className="h-7 text-[11px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface DroppableColumnProps {
  columnId: TaskStatus;
  droppableId: string;
  title: string;
  tasks: TaskDTO[];
  projects: ProjectDTO[];
  defaultProjectId?: string;
  stretchHeight?: boolean;
  onSelectTask: (task: TaskDTO) => void;
  onQuickCreateTask: (
    status: TaskStatus,
    title: string,
    projectId?: string
  ) => Promise<void>;
  onSubtaskToggled: (
    taskId: string,
    subtaskId: string,
    completed: boolean
  ) => void;
  onSubtaskAdded: (taskId: string, title: string) => Promise<void>;
}

function DroppableColumn({
  columnId,
  droppableId,
  title,
  tasks,
  projects,
  defaultProjectId,
  stretchHeight = false,
  onSelectTask,
  onQuickCreateTask,
  onSubtaskToggled,
  onSubtaskAdded,
}: DroppableColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId,
    data: {
      type: 'COLUMN',
      columnId,
    },
  });

  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [selectedProjId, setSelectedProjId] = useState(
    defaultProjectId || projects[0]?.id || ''
  );
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedProjId && (defaultProjectId || projects[0]?.id)) {
      setSelectedProjId(defaultProjectId || projects[0].id);
    }
  }, [defaultProjectId, projects, selectedProjId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setInlineError('Please enter a task title.');
      return;
    }
    const pid = defaultProjectId || selectedProjId || projects[0]?.id;
    submittingRef.current = true;
    setSubmitting(true);
    setInlineError(null);
    try {
      await onQuickCreateTask(columnId, trimmed, pid);
      setNewTitle('');
      setAdding(false);
    } catch (err: unknown) {
      setInlineError(
        err instanceof Error ? err.message : 'Unable to create task.'
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const getStatusDotColor = (status: TaskStatus) => {
    switch (status) {
      case 'BACKLOG':
        return 'bg-text-muted';
      case 'TODO':
        return 'bg-info';
      case 'IN_PROGRESS':
        return 'bg-primary';
      case 'CODE_REVIEW':
        return 'bg-purple-500';
      case 'CLIENT_QA':
        return 'bg-warning';
      case 'DONE':
        return 'bg-success';
      default:
        return 'bg-text-muted';
    }
  };

  return (
    <section
      ref={setNodeRef}
      aria-label={`${title} column`}
      className={`flex flex-col w-72 sm:w-80 xl:w-auto xl:flex-1 xl:min-w-[220px] xl:shrink shrink-0 rounded-xl border transition-colors ${
        isOver
          ? 'bg-primary-soft/20 border-primary ring-2 ring-primary/25'
          : 'bg-surface-secondary/75 border-border'
      }`}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-border bg-surface rounded-t-xl">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${getStatusDotColor(columnId)}`}
            aria-hidden="true"
          />
          <h3 className="text-xs font-semibold tracking-tight text-text-primary">
            {title}
          </h3>
          <Badge variant="outline" size="xs">
            {tasks.length}
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setAdding((prev) => !prev)}
          aria-label={`Quick add card to ${title}`}
          className="text-text-secondary hover:text-text-primary"
        >
          <Plus className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Quick Add Card Form */}
      {adding && (
        <form
          onSubmit={handleCreate}
          className="p-2.5 m-2 rounded-lg bg-surface border border-primary/40 shadow-sm space-y-2"
        >
          <label htmlFor={`add-card-${droppableId}`} className="sr-only">
            Card Title
          </label>
          <Input
            id={`add-card-${droppableId}`}
            inputSize="sm"
            type="text"
            required
            autoFocus
            value={newTitle}
            onChange={(e) => {
              setNewTitle(e.target.value);
              if (inlineError) setInlineError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setAdding(false);
                setInlineError(null);
              }
            }}
            placeholder="Task title (press Enter to add)..."
          />
          {!defaultProjectId && projects.length === 0 && (
            <p className="text-[11px] text-text-muted">
              Creates &ldquo;General&rdquo; project automatically
            </p>
          )}
          {inlineError && (
            <p role="alert" className="text-[11px] text-danger font-medium">
              {inlineError}
            </p>
          )}
          {!defaultProjectId && projects.length > 1 && (
            <div>
              <label htmlFor={`add-proj-${droppableId}`} className="sr-only">
                Project
              </label>
              <Select
                id={`add-proj-${droppableId}`}
                selectSize="sm"
                value={selectedProjId}
                onChange={(e) => setSelectedProjId(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => setAdding(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="xs"
              disabled={submitting}
            >
              {submitting ? 'Adding...' : 'Add'}
            </Button>
          </div>
        </form>
      )}

      {/* Sortable Cards Container */}
      <div
        className={`flex-1 p-2 space-y-2 ${
          stretchHeight
            ? 'min-h-[300px] lg:min-h-[calc(100vh-300px)]'
            : 'min-h-[220px]'
        }`}
      >
        <SortableContext
          items={tasks.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map((task) => (
            <SortableTaskCard
              key={task.id}
              task={task}
              onSelect={onSelectTask}
              onSubtaskToggled={onSubtaskToggled}
              onSubtaskAdded={onSubtaskAdded}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && !adding && (
          <div className="h-24 rounded-lg border border-dashed border-border flex items-center justify-center">
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="text-xs font-medium text-text-muted hover:text-primary transition-colors"
            >
              + Add card
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function KanbanBoard({
  tasks,
  projects,
  swimlane,
  defaultProjectId,
  onTaskMove,
  onSelectTask,
  onQuickCreateTask,
  onSubtaskToggled,
  onSubtaskAdded,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<TaskDTO | null>(null);
  const [moveAnnouncement, setMoveAnnouncement] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const t = event.active.data.current?.task as TaskDTO | undefined;
    if (t) setActiveTask(t);
  };

  const resolveDestinationStatus = (
    over: DragOverEvent['over']
  ): TaskStatus | null => {
    if (!over) return null;
    const overData = over.data.current;
    if (overData?.type === 'COLUMN') {
      return overData.columnId as TaskStatus;
    }
    if (overData?.type === 'TASK') {
      return (overData.task as TaskDTO).status;
    }
    const idStr = String(over.id);
    for (const col of KANBAN_COLUMNS) {
      if (idStr === col.id || idStr.endsWith(`::${col.id}`)) {
        return col.id;
      }
    }
    return null;
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;

    const draggedTask = tasks.find((t) => t.id === active.id);
    if (!draggedTask) return;

    const targetStatus = resolveDestinationStatus(over);
    if (!targetStatus) return;

    const colTasks = tasks
      .filter((t) => t.status === targetStatus && t.id !== draggedTask.id)
      .sort((a, b) => a.order - b.order);

    let newOrder = 1000;
    const overTask = tasks.find((t) => t.id === over.id);

    if (overTask && overTask.id !== draggedTask.id) {
      const overIndex = colTasks.findIndex((t) => t.id === overTask.id);
      if (overIndex === 0) {
        newOrder = colTasks[0].order / 2;
      } else if (overIndex > 0) {
        const prev = colTasks[overIndex - 1].order;
        const curr = colTasks[overIndex].order;
        newOrder = (prev + curr) / 2;
      } else {
        const last = colTasks[colTasks.length - 1];
        newOrder = last ? last.order + 1000 : 1000;
      }
    } else {
      const last = colTasks[colTasks.length - 1];
      newOrder = last ? last.order + 1000 : 1000;
    }

    if (draggedTask.status === targetStatus && draggedTask.order === newOrder) {
      return;
    }

    const colLabel =
      KANBAN_COLUMNS.find((c) => c.id === targetStatus)?.title || targetStatus;
    setMoveAnnouncement(`Moved ${draggedTask.title} to ${colLabel}`);
    await onTaskMove(draggedTask.id, targetStatus, newOrder);
  };

  // Build swimlane groups
  const swimlaneGroups: {
    id: string;
    title: string;
    subtitle?: string;
    badgeColor?: string;
    defaultProjectId?: string;
    filterFn: (t: TaskDTO) => boolean;
  }[] = React.useMemo(() => {
    if (swimlane === 'PROJECT') {
      return projects.map((proj) => ({
        id: `proj-${proj.id}`,
        title: proj.name,
        subtitle: proj.githubRepo
          ? `${proj.githubRepo} (${proj.githubAccount?.label || 'GitHub'})`
          : 'Local Project',
        badgeColor: proj.color,
        defaultProjectId: proj.id,
        filterFn: (t: TaskDTO) => t.projectId === proj.id,
      }));
    }

    if (swimlane === 'ACCOUNT') {
      const map = new Map<
        string,
        { id: string; title: string; subtitle: string }
      >();
      for (const p of projects) {
        if (p.githubAccount) {
          map.set(p.githubAccount.id, {
            id: p.githubAccount.id,
            title: p.githubAccount.label,
            subtitle: `@${p.githubAccount.username}`,
          });
        }
      }
      return Array.from(map.values()).map((acc) => ({
        id: `acc-${acc.id}`,
        title: acc.title,
        subtitle: acc.subtitle,
        filterFn: (t: TaskDTO) => t.project?.githubAccountId === acc.id,
      }));
    }

    if (swimlane === 'CLIENT') {
      const map = new Map<
        string,
        { id: string; title: string; subtitle: string }
      >();
      for (const p of projects) {
        if (p.client) {
          map.set(p.client.id, {
            id: p.client.id,
            title: p.client.company || p.client.name,
            subtitle: `Lead: ${p.client.name}`,
          });
        }
      }
      return Array.from(map.values()).map((cl) => ({
        id: `client-${cl.id}`,
        title: cl.title,
        subtitle: cl.subtitle,
        filterFn: (t: TaskDTO) => t.project?.clientId === cl.id,
      }));
    }

    if (swimlane === 'PRIORITY') {
      const levels: Priority[] = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'];
      return levels.map((lvl) => ({
        id: `prio-${lvl}`,
        title: `${lvl} Priority`,
        filterFn: (t: TaskDTO) => t.priority === lvl,
      }));
    }

    return [
      {
        id: 'all',
        title: 'All Active Projects & Repositories',
        defaultProjectId,
        filterFn: () => true,
      },
    ];
  }, [swimlane, projects, defaultProjectId]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragCancel={() => {
        setActiveTask(null);
        setMoveAnnouncement('Drag cancelled');
      }}
      onDragEnd={handleDragEnd}
    >
      <div role="status" aria-live="polite" className="sr-only">
        {moveAnnouncement}
      </div>

      <div className="space-y-6 pb-6">
        {swimlaneGroups.map((lane) => {
          const laneTasks = tasks.filter(lane.filterFn);

          return (
            <div key={lane.id} className="space-y-2.5">
              {swimlane !== 'NONE' && (
                <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-surface border border-border">
                  <div className="flex items-center gap-2.5">
                    {lane.badgeColor && (
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: lane.badgeColor }}
                      />
                    )}
                    <div>
                      <h2 className="text-[13px] font-semibold text-text-primary tracking-tight">
                        {lane.title}
                      </h2>
                      {lane.subtitle && (
                        <p className="text-[11px] text-text-secondary">
                          {lane.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <Badge variant="outline" size="xs">
                    {laneTasks.length} tasks
                  </Badge>
                </div>
              )}

              <div className="flex gap-3 overflow-x-auto pb-2 pt-0.5">
                {KANBAN_COLUMNS.map((col) => {
                  const colTasks = laneTasks
                    .filter((t) => t.status === col.id)
                    .sort((a, b) => a.order - b.order);

                  return (
                    <DroppableColumn
                      key={`${lane.id}::${col.id}`}
                      columnId={col.id}
                      droppableId={`${lane.id}::${col.id}`}
                      title={col.title}
                      tasks={colTasks}
                      projects={projects}
                      defaultProjectId={lane.defaultProjectId}
                      stretchHeight={swimlaneGroups.length === 1}
                      onSelectTask={onSelectTask}
                      onQuickCreateTask={onQuickCreateTask}
                      onSubtaskToggled={onSubtaskToggled}
                      onSubtaskAdded={onSubtaskAdded}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Crisp Drag Overlay */}
      <DragOverlay>
        {activeTask ? (
          <div className="w-72 sm:w-80 rounded-lg bg-surface border-2 border-primary shadow-overlay p-3.5 opacity-95 pointer-events-none">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-medium text-text-secondary truncate">
                {activeTask.project?.name}
              </span>
              <PriorityIndicator priority={activeTask.priority} compact />
            </div>
            <p className="text-[13px] font-semibold text-text-primary leading-snug">
              {activeTask.title}
            </p>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
