'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { TaskDTO, ProjectDTO, MilestoneDTO } from '@/lib/types';
import { isMilestoneOverdue, isTaskOverdue } from '@/lib/workspace-helpers';
import {
  addDays,
  differenceInCalendarDays,
  format,
  startOfDay,
} from 'date-fns';
import {
  Calendar,
  Flag,
  Plus,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/overlays';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';

export type TimelineGroupBy = 'PROJECT' | 'MILESTONE';
export type TimelineScaleDays = 14 | 30 | 90;

interface TimelineGanttViewProps {
  tasks: TaskDTO[];
  projects: ProjectDTO[];
  defaultProjectId?: string;
  onSelectTask: (task: TaskDTO) => void;
  onShiftTaskDates: (
    taskId: string,
    startDate: string,
    dueDate: string
  ) => Promise<void>;
  onMilestoneCreated: () => Promise<void>;
}

export function TimelineGanttView({
  tasks,
  projects,
  defaultProjectId,
  onSelectTask,
  onShiftTaskDates,
  onMilestoneCreated,
}: TimelineGanttViewProps) {
  const [windowDays, setWindowDays] = useState<TimelineScaleDays>(30);
  const [groupBy, setGroupBy] = useState<TimelineGroupBy>('PROJECT');
  const [offsetDays, setOffsetDays] = useState<number>(-4);

  // Milestone Create / Edit Modal
  const [showMilestoneModal, setShowMilestoneModal] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<MilestoneDTO | null>(
    null
  );
  const [msTitle, setMsTitle] = useState('');
  const [msDesc, setMsDesc] = useState('');
  const [msProjectId, setMsProjectId] = useState(
    defaultProjectId || projects[0]?.id || ''
  );
  const [msStatus, setMsStatus] = useState<'ACTIVE' | 'COMPLETED'>('ACTIVE');
  const [msStart, setMsStart] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [msDue, setMsDue] = useState(
    format(addDays(new Date(), 14), 'yyyy-MM-dd')
  );
  const [savingMs, setSavingMs] = useState(false);
  const [confirmDeleteMs, setConfirmDeleteMs] = useState(false);
  const [msError, setMsError] = useState<string | null>(null);

  const today = startOfDay(new Date());
  const timelineStart = addDays(today, offsetDays);
  const nowMs = Date.now();

  const daysArray = Array.from({ length: windowDays }, (_, idx) =>
    addDays(timelineStart, idx)
  );

  const todayOffsetIndex = differenceInCalendarDays(today, timelineStart);
  const todayLeftPct =
    todayOffsetIndex >= 0 && todayOffsetIndex < windowDays
      ? ((todayOffsetIndex + 0.5) / windowDays) * 100
      : null;

  const computeBarGeometry = (
    startStr: string | null,
    endStr: string | null
  ) => {
    const hasDates = Boolean(startStr || endStr);
    const start = startStr
      ? startOfDay(new Date(startStr))
      : endStr
      ? addDays(startOfDay(new Date(endStr)), -3)
      : today;
    const end = endStr
      ? startOfDay(new Date(endStr))
      : addDays(start, 3);

    const startDiff = differenceInCalendarDays(start, timelineStart);
    const duration = Math.max(1, differenceInCalendarDays(end, start) + 1);

    const isOutOfRange =
      startDiff >= windowDays || startDiff + duration <= 0;

    const clampedStart = Math.max(0, Math.min(windowDays - 1, startDiff));
    const clampedEnd = Math.max(
      clampedStart + 1,
      Math.min(windowDays, startDiff + duration)
    );

    const leftPct = (clampedStart / windowDays) * 100;
    const widthPct = Math.max(
      Math.max(2.5, 100 / windowDays),
      ((clampedEnd - clampedStart) / windowDays) * 100
    );

    return { leftPct, widthPct, start, end, hasDates, isOutOfRange };
  };

  const handleShiftTask = async (task: TaskDTO, deltaDays: number) => {
    const curStart = task.startDate
      ? startOfDay(new Date(task.startDate))
      : task.dueDate
      ? addDays(startOfDay(new Date(task.dueDate)), -3)
      : today;
    const curDue = task.dueDate
      ? startOfDay(new Date(task.dueDate))
      : addDays(curStart, 3);

    const nextStart = addDays(curStart, deltaDays).toISOString();
    const nextDue = addDays(curDue, deltaDays).toISOString();
    await onShiftTaskDates(task.id, nextStart, nextDue);
  };

  const openCreateMilestone = (presetProjectId?: string) => {
    setEditingMilestone(null);
    setMsTitle('');
    setMsDesc('');
    setMsProjectId(presetProjectId || defaultProjectId || projects[0]?.id || '');
    setMsStatus('ACTIVE');
    setMsStart(format(new Date(), 'yyyy-MM-dd'));
    setMsDue(format(addDays(new Date(), 14), 'yyyy-MM-dd'));
    setConfirmDeleteMs(false);
    setMsError(null);
    setShowMilestoneModal(true);
  };

  const openEditMilestone = (ms: MilestoneDTO) => {
    setEditingMilestone(ms);
    setMsTitle(ms.title);
    setMsDesc(ms.description || '');
    setMsProjectId(ms.projectId);
    setMsStatus(ms.status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE');
    setMsStart(
      ms.startDate
        ? ms.startDate.slice(0, 10)
        : format(new Date(), 'yyyy-MM-dd')
    );
    setMsDue(
      ms.dueDate
        ? ms.dueDate.slice(0, 10)
        : format(addDays(new Date(), 14), 'yyyy-MM-dd')
    );
    setConfirmDeleteMs(false);
    setMsError(null);
    setShowMilestoneModal(true);
  };

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msTitle.trim()) return;
    setSavingMs(true);
    setMsError(null);
    try {
      const isEdit = Boolean(editingMilestone);
      const res = await fetch('/api/milestones', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit && editingMilestone ? { id: editingMilestone.id } : {}),
          title: msTitle.trim(),
          description: msDesc.trim() || null,
          projectId: msProjectId || defaultProjectId || projects[0]?.id,
          status: msStatus,
          startDate: msStart || null,
          dueDate: msDue || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsError(data.error || 'Failed to save milestone.');
        return;
      }
      setShowMilestoneModal(false);
      await onMilestoneCreated();
    } catch (err: unknown) {
      setMsError(
        err instanceof Error ? err.message : 'Unable to save milestone.'
      );
    } finally {
      setSavingMs(false);
    }
  };

  const handleDeleteMilestone = async () => {
    if (!editingMilestone) return;
    setSavingMs(true);
    try {
      const res = await fetch(
        `/api/milestones?id=${encodeURIComponent(editingMilestone.id)}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setShowMilestoneModal(false);
        await onMilestoneCreated();
      }
    } finally {
      setSavingMs(false);
    }
  };

  const scaleOptions: { days: TimelineScaleDays; label: string }[] = [
    { days: 14, label: '2 Weeks' },
    { days: 30, label: '1 Month' },
    { days: 90, label: '3 Months' },
  ];

  const allMilestonesWithProject = projects.flatMap((p) =>
    (p.milestones || []).map((m) => ({
      milestone: m,
      project: p,
    }))
  );
  const unscheduledCount = tasks.filter(
    (t) => !t.startDate && !t.dueDate
  ).length;

  const renderTaskRow = (task: TaskDTO) => {
    const geom = computeBarGeometry(task.startDate, task.dueDate);
    const doneSubtasks = task.subtasks.filter((s) => s.completed).length;
    const totalSubtasks = task.subtasks.length;
    const overdue = isTaskOverdue(task, nowMs);

    const barStyles =
      !geom.hasDates
        ? 'bg-surface-secondary border-dashed border-border text-text-muted'
        : task.status === 'DONE'
        ? 'bg-success-soft border-success/35 text-success'
        : overdue || task.priority === 'URGENT'
        ? 'bg-danger-soft border-danger/35 text-danger'
        : 'bg-primary-soft border-primary/35 text-primary';

    return (
      <div
        key={task.id}
        className="grid grid-cols-12 border-b border-border-subtle hover:bg-surface-hover transition-colors"
      >
        <div className="col-span-4 px-4 py-2.5 border-r border-border flex items-center justify-between gap-2 sticky left-0 z-10 bg-surface">
          <button
            type="button"
            onClick={() => onSelectTask(task)}
            className="text-left min-w-0 flex-1 group focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary rounded"
          >
            <div className="flex items-center gap-1.5">
              {task.status === 'DONE' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
              )}
              <span
                className={`text-xs font-medium truncate transition-colors ${
                  task.status === 'DONE'
                    ? 'line-through text-text-muted'
                    : 'text-text-primary group-hover:text-primary'
                }`}
              >
                {task.title}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-text-secondary mt-0.5 font-mono">
              <span>{task.status.replace(/_/g, ' ')}</span>
              {task.githubIssueNumber && (
                <span className="inline-flex items-center gap-0.5 text-primary">
                  <GitBranch className="w-2.5 h-2.5" />#{task.githubIssueNumber}
                </span>
              )}
              {totalSubtasks > 0 && (
                <span>
                  · {doneSubtasks}/{totalSubtasks}
                </span>
              )}
              {!geom.hasDates && (
                <span className="text-warning font-sans">· Unscheduled</span>
              )}
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleShiftTask(task, -1)}
              title="Shift schedule 1 day earlier"
              className="px-1.5 py-0.5 rounded bg-surface-secondary hover:bg-surface-hover border border-border text-[10px] text-text-secondary transition-colors"
            >
              -1d
            </button>
            <button
              type="button"
              onClick={() => handleShiftTask(task, 1)}
              title="Shift schedule 1 day later"
              className="px-1.5 py-0.5 rounded bg-surface-secondary hover:bg-surface-hover border border-border text-[10px] text-text-secondary transition-colors"
            >
              +1d
            </button>
          </div>
        </div>

        <div className="col-span-8 relative h-12 flex items-center overflow-hidden">
          {todayLeftPct !== null && (
            <div
              style={{ left: `${todayLeftPct}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-primary/40 z-10 pointer-events-none"
            />
          )}
          {geom.hasDates && geom.isOutOfRange ? (
            <div className="px-3 text-[11px] text-text-muted italic">
              Outside window ({format(geom.start, 'MMM d')} –{' '}
              {format(geom.end, 'MMM d')})
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTask(task)}
              style={{
                left: `${geom.leftPct}%`,
                width: `${geom.widthPct}%`,
              }}
              className={`absolute h-7 rounded-md border px-2 flex items-center justify-between gap-2 text-[11px] font-medium hover:brightness-95 transition-all truncate ${barStyles}`}
            >
              <span className="truncate">{task.title}</span>
              <span className="text-[10px] opacity-80 shrink-0 font-mono">
                {geom.hasDates
                  ? `${format(geom.start, 'MMM d')} – ${format(
                      geom.end,
                      'MMM d'
                    )}`
                  : 'Set dates'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderMilestoneRow = (ms: MilestoneDTO, project?: ProjectDTO) => {
    const geom = computeBarGeometry(ms.startDate, ms.dueDate);
    const msOverdue = isMilestoneOverdue(ms, nowMs);
    return (
      <div
        key={ms.id}
        className="grid grid-cols-12 border-b border-border-subtle bg-warning-soft/25"
      >
        <button
          type="button"
          onClick={() => openEditMilestone(ms)}
          className="col-span-4 px-4 py-2.5 border-r border-border flex items-center justify-between gap-2 text-left sticky left-0 z-10 bg-surface hover:bg-surface-hover transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Flag
              className={`w-3.5 h-3.5 shrink-0 ${
                ms.status === 'COMPLETED'
                  ? 'text-success'
                  : msOverdue
                  ? 'text-danger'
                  : 'text-warning'
              }`}
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-text-primary truncate">
                {ms.title}
              </div>
              <div className="text-[10px] text-text-secondary truncate">
                {project ? `${project.name} · ` : ''}
                Due:{' '}
                {ms.dueDate
                  ? format(new Date(ms.dueDate), 'MMM d, yyyy')
                  : 'TBD'}
              </div>
            </div>
          </div>
          <Badge
            variant={
              ms.status === 'COMPLETED'
                ? 'success-light'
                : msOverdue
                ? 'destructive-light'
                : 'warning-light'
            }
            size="xs"
          >
            {ms.status === 'COMPLETED'
              ? 'Done'
              : msOverdue
              ? 'Overdue'
              : 'Milestone'}
          </Badge>
        </button>

        <div className="col-span-8 relative h-11 flex items-center overflow-hidden">
          {todayLeftPct !== null && (
            <div
              style={{ left: `${todayLeftPct}%` }}
              className="absolute top-0 bottom-0 w-0.5 bg-primary/40 z-10 pointer-events-none"
            />
          )}
          <button
            type="button"
            onClick={() => openEditMilestone(ms)}
            style={{
              left: `${geom.leftPct}%`,
              width: `${geom.widthPct}%`,
            }}
            className={`absolute h-6 rounded-md border px-2.5 flex items-center justify-between text-[11px] font-semibold truncate transition-all hover:brightness-95 ${
              ms.status === 'COMPLETED'
                ? 'bg-success-soft border-success/40 text-success'
                : msOverdue
                ? 'bg-danger-soft border-danger/40 text-danger'
                : 'bg-warning-soft border-warning/40 text-warning'
            }`}
          >
            <span className="truncate">★ {ms.title}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-surface border border-border">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary-soft border border-primary/20 text-primary">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-text-primary tracking-tight">
                Roadmap &amp; Timeline
              </h2>
              {unscheduledCount > 0 && (
                <Badge variant="outline" size="xs">
                  {unscheduledCount} unscheduled
                </Badge>
              )}
            </div>
            <p className="text-xs text-text-secondary">
              {format(timelineStart, 'MMM d, yyyy')} –{' '}
              {format(addDays(timelineStart, windowDays - 1), 'MMM d, yyyy')} ·
              Click any milestone or task bar to edit
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Group By Toggle */}
          <Select
            aria-label="Timeline grouping"
            selectSize="sm"
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as TimelineGroupBy)}
            className="w-auto"
          >
            <option value="PROJECT">Group by Project</option>
            <option value="MILESTONE">Group by Milestone</option>
          </Select>

          {/* Horizontal Pan Controls */}
          <div className="inline-flex items-center rounded-lg bg-surface-secondary border border-border p-0.5">
            <button
              type="button"
              onClick={() => setOffsetDays((d) => d - 7)}
              className="px-2 py-1 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface inline-flex items-center gap-0.5 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>-1w</span>
            </button>
            <button
              type="button"
              onClick={() => setOffsetDays(-4)}
              className="px-2.5 py-1 rounded-md text-xs font-medium text-primary hover:bg-surface transition-colors"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setOffsetDays((d) => d + 7)}
              className="px-2 py-1 rounded-md text-xs text-text-secondary hover:text-text-primary hover:bg-surface inline-flex items-center gap-0.5 transition-colors"
            >
              <span>+1w</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Zoom Scale Buttons (2w / 1m / 3m) */}
          <div
            role="group"
            aria-label="Timeline scale"
            className="inline-flex items-center rounded-lg bg-surface-secondary border border-border p-0.5"
          >
            {scaleOptions.map((opt) => (
              <button
                key={opt.days}
                type="button"
                aria-pressed={windowDays === opt.days}
                onClick={() => setWindowDays(opt.days)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  windowDays === opt.days
                    ? 'bg-surface text-text-primary border border-border shadow-xs'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => openCreateMilestone()}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Milestone</span>
          </Button>
        </div>
      </div>

      {/* Gantt Grid Container */}
      <div className="rounded-lg bg-surface border border-border overflow-x-auto">
        <div
          className={
            windowDays === 90 ? 'min-w-[1320px]' : 'min-w-[1040px]'
          }
        >
          {/* Date Header Row */}
          <div className="grid grid-cols-12 border-b border-border bg-surface-secondary sticky top-0 z-20">
            <div className="col-span-4 px-4 py-2.5 border-r border-border text-[11px] font-semibold uppercase tracking-wider text-text-secondary sticky left-0 z-30 bg-surface-secondary">
              {groupBy === 'PROJECT'
                ? 'Project / Milestone / Task'
                : 'Milestone / Linked Tasks'}
            </div>
            <div className="col-span-8 relative flex">
              {daysArray.map((day, idx) => {
                const isCurrentDay = differenceInCalendarDays(day, today) === 0;
                const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                const showDenseLabel =
                  windowDays <= 30 ||
                  day.getDate() === 1 ||
                  day.getDay() === 1 ||
                  isCurrentDay;

                return (
                  <div
                    key={idx}
                    style={{ width: `${100 / windowDays}%` }}
                    className={`py-1.5 text-center border-r border-border-subtle text-[10px] ${
                      isCurrentDay
                        ? 'bg-primary-soft text-primary font-bold'
                        : isWeekend
                        ? 'bg-surface-secondary text-text-muted'
                        : 'text-text-secondary'
                    }`}
                  >
                    <div className="leading-none">
                      {windowDays <= 30
                        ? format(day, 'EEE').slice(0, 1)
                        : day.getDate() === 1
                        ? format(day, 'MMM')
                        : ''}
                    </div>
                    <div className="mt-0.5 leading-none">
                      {showDenseLabel ? format(day, 'd') : '·'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rows */}
          <div className="divide-y divide-border-subtle">
            {groupBy === 'PROJECT' ? (
              projects.map((project) => {
                const projectTasks = tasks.filter(
                  (t) => t.projectId === project.id
                );
                const projectMilestones = project.milestones || [];

                return (
                  <div key={project.id}>
                    <div className="grid grid-cols-12 bg-surface-secondary/70 border-b border-border">
                      <div className="col-span-4 px-4 py-2.5 border-r border-border flex items-center justify-between gap-2 sticky left-0 z-10 bg-surface-secondary">
                        <Link
                          href={`/projects/${project.id}`}
                          className="flex items-center gap-2 min-w-0 group"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: project.color }}
                          />
                          <span className="text-xs font-semibold text-text-primary group-hover:text-primary truncate">
                            {project.name}
                          </span>
                        </Link>
                        {project.githubRepo && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border text-text-secondary shrink-0 hidden xl:inline">
                            {project.githubRepo}
                          </span>
                        )}
                      </div>
                      <div className="col-span-8 py-2.5 px-3 flex items-center justify-between text-xs text-text-secondary">
                        <span>
                          {projectMilestones.length} milestones ·{' '}
                          {projectTasks.length} tasks
                          {project.client
                            ? ` · ${project.client.company || project.client.name}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => openCreateMilestone(project.id)}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          + Add milestone
                        </button>
                      </div>
                    </div>

                    {projectMilestones.map((ms) => renderMilestoneRow(ms))}
                    {projectTasks.map((task) => renderTaskRow(task))}
                  </div>
                );
              })
            ) : (
              <>
                {allMilestonesWithProject.map(({ milestone, project }) => {
                  const linkedTasks = tasks.filter(
                    (t) => t.milestoneId === milestone.id
                  );
                  return (
                    <div key={milestone.id}>
                      {renderMilestoneRow(milestone, project)}
                      {linkedTasks.length > 0 ? (
                        linkedTasks.map((task) => renderTaskRow(task))
                      ) : (
                        <div className="px-4 py-2 text-[11px] text-text-muted bg-surface border-b border-border-subtle">
                          No tasks currently linked to &ldquo;{milestone.title}
                          &rdquo; (assign a milestone inside Task Detail).
                        </div>
                      )}
                    </div>
                  );
                })}

                {tasks.filter((t) => !t.milestoneId).length > 0 && (
                  <div>
                    <div className="grid grid-cols-12 bg-surface-secondary/70 border-b border-border">
                      <div className="col-span-4 px-4 py-2.5 border-r border-border text-xs font-semibold text-text-secondary sticky left-0 z-10 bg-surface-secondary">
                        Unassigned to a Milestone
                      </div>
                      <div className="col-span-8 px-3 py-2.5 text-xs text-text-muted">
                        {tasks.filter((t) => !t.milestoneId).length} tasks with
                        no milestone linkage
                      </div>
                    </div>
                    {tasks
                      .filter((t) => !t.milestoneId)
                      .map((task) => renderTaskRow(task))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Milestone Modal */}
      <Modal
        open={showMilestoneModal}
        onClose={() => setShowMilestoneModal(false)}
        title={
          editingMilestone
            ? `Edit Milestone · ${editingMilestone.title}`
            : 'Create Roadmap Milestone'
        }
        subtitle="Schedule or update a project milestone deadline"
      >
        <form onSubmit={handleSaveMilestone} className="space-y-4">
          {msError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger"
            >
              {msError}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="ms-title"
              className="text-xs font-medium text-text-primary"
            >
              Milestone Title <span aria-hidden="true">*</span>
            </label>
            <Input
              id="ms-title"
              name="title"
              type="text"
              required
              autoFocus
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="e.g., v2.5 Production Release"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="ms-project"
                className="text-xs font-medium text-text-primary"
              >
                Project
              </label>
              <Select
                id="ms-project"
                name="projectId"
                disabled={Boolean(editingMilestone)}
                value={msProjectId}
                onChange={(e) => setMsProjectId(e.target.value)}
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
                htmlFor="ms-status"
                className="text-xs font-medium text-text-primary"
              >
                Milestone Status
              </label>
              <Select
                id="ms-status"
                name="status"
                value={msStatus}
                onChange={(e) =>
                  setMsStatus(e.target.value as 'ACTIVE' | 'COMPLETED')
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="ms-start"
                className="text-xs font-medium text-text-primary"
              >
                Start Date
              </label>
              <Input
                id="ms-start"
                name="startDate"
                type="date"
                value={msStart}
                onChange={(e) => setMsStart(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="ms-due"
                className="text-xs font-medium text-text-primary"
              >
                Target Due Date
              </label>
              <Input
                id="ms-due"
                name="dueDate"
                type="date"
                value={msDue}
                onChange={(e) => setMsDue(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="ms-desc"
              className="text-xs font-medium text-text-primary"
            >
              Description / Deliverables
            </label>
            <Textarea
              id="ms-desc"
              name="description"
              rows={3}
              value={msDesc}
              onChange={(e) => setMsDesc(e.target.value)}
              placeholder="Key deliverables included in this milestone..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
            <div>
              {editingMilestone &&
                (confirmDeleteMs ? (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="danger"
                      size="xs"
                      disabled={savingMs}
                      onClick={handleDeleteMilestone}
                    >
                      Confirm Delete
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setConfirmDeleteMs(false)}
                    >
                      Keep
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="destructive-soft"
                    size="sm"
                    onClick={() => setConfirmDeleteMs(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </Button>
                ))}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowMilestoneModal(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={savingMs}
              >
                {savingMs ? 'Saving...' : 'Save Milestone'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
