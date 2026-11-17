'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  TaskDTO,
  ProjectDTO,
  ClientTicketDTO,
  KANBAN_COLUMNS,
  TaskStatus,
  Priority,
  TaskType,
} from '@/lib/types';
import { Modal } from '@/components/ui/overlays';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import { format, formatDistanceToNow } from 'date-fns';
import {
  CheckSquare,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Plus,
  Trash2,
  Send,
  Calendar,
  Flag,
  Tag,
  Layers,
  Building2,
  User,
  Paperclip,
  Clock,
  FolderKanban,
} from 'lucide-react';

interface TaskDetailModalProps {
  task: TaskDTO | null;
  projects: ProjectDTO[];
  knownAssignees?: string[];
  originTicketFull?: ClientTicketDTO | null;
  onClose: () => void;
  onTaskUpdated: (updated: TaskDTO) => void;
  onTaskDeleted: (taskId: string) => void;
  onSubtaskToggled: (
    taskId: string,
    subtaskId: string,
    completed: boolean
  ) => void;
  onSubtaskAdded: (taskId: string, title: string) => Promise<void>;
  onSubtaskDeleted: (taskId: string, subtaskId: string) => Promise<void>;
  onPushToGitHub: (taskId: string) => Promise<void>;
}

export function TaskDetailModal({
  task,
  projects,
  knownAssignees = ['Alex (Lead)'],
  originTicketFull,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
  onSubtaskToggled,
  onSubtaskAdded,
  onSubtaskDeleted,
  onPushToGitHub,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [status, setStatus] = useState<TaskStatus>(task?.status || 'TODO');
  const [priority, setPriority] = useState<Priority>(
    task?.priority || 'MEDIUM'
  );
  const [type, setType] = useState<TaskType>(task?.type || 'TASK');
  const [projectId, setProjectId] = useState(task?.projectId || '');
  const [milestoneId, setMilestoneId] = useState(task?.milestoneId || '');
  const [assignee, setAssignee] = useState(task?.assignee || '');
  const [startDate, setStartDate] = useState(
    task?.startDate ? task.startDate.slice(0, 10) : ''
  );
  const [dueDate, setDueDate] = useState(
    task?.dueDate ? task.dueDate.slice(0, 10) : ''
  );
  const [labelsInput, setLabelsInput] = useState(
    task?.labels?.join(', ') || ''
  );
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [pushingGh, setPushingGh] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  React.useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setStatus(task.status);
      setPriority(task.priority);
      setType(task.type);
      setProjectId(task.projectId);
      setMilestoneId(task.milestoneId || '');
      setAssignee(task.assignee || '');
      setStartDate(task.startDate ? task.startDate.slice(0, 10) : '');
      setDueDate(task.dueDate ? task.dueDate.slice(0, 10) : '');
      setLabelsInput(task.labels?.join(', ') || '');
      setConfirmDelete(false);
      setFormError(null);
    }
  }, [task]);

  if (!task) return null;

  const selectedProject = projects.find((p) => p.id === projectId);
  const availableMilestones = selectedProject?.milestones || [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      const parsedLabels = labelsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/tasks', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: task.id,
          title,
          description,
          status,
          priority,
          type,
          projectId,
          milestoneId: milestoneId || null,
          assignee: assignee.trim() || null,
          startDate: startDate || null,
          dueDate: dueDate || null,
          labels: parsedLabels,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.task) {
        setFormError(data.error || 'Failed to save changes.');
        return;
      }
      onTaskUpdated(data.task);
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Network error saving task.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubtask = async () => {
    if (!newSubtaskTitle.trim()) return;
    await onSubtaskAdded(task.id, newSubtaskTitle.trim());
    setNewSubtaskTitle('');
  };

  const handlePushGitHub = async () => {
    setPushingGh(true);
    setFormError(null);
    try {
      await onPushToGitHub(task.id);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to push issue to GitHub.'
      );
    } finally {
      setPushingGh(false);
    }
  };

  const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
  const totalSubtasks = task.subtasks.length;
  const progressPct =
    totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  const originAttachments = originTicketFull?.attachments || [];

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title={task.title}
      subtitle={`${selectedProject?.name || 'Project'} · ${
        selectedProject?.githubRepo || 'Local Repository'
      }`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSave} className="space-y-5">
        {formError && (
          <div
            role="alert"
            className="px-3 py-2 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger"
          >
            {formError}
          </div>
        )}

        {/* GitHub, Status & Origin Meta Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-surface-secondary border border-border">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} size="sm" />
            <PriorityIndicator priority={priority} />

            {task.githubIssueNumber ? (
              <a
                href={task.githubIssueUrl || '#'}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-mono font-medium px-2 py-0.5 rounded-md bg-primary-soft text-primary border border-primary/25 hover:underline"
              >
                <GitBranch className="w-3 h-3" />
                {selectedProject?.githubRepo} #{task.githubIssueNumber}
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <Badge variant="secondary" size="xs">
                Local Only (Not on GitHub)
              </Badge>
            )}

            {task.githubPrUrl && (
              <a
                href={task.githubPrUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/25 hover:underline"
              >
                <GitPullRequest className="w-3 h-3" />
                Pull Request
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            {task.originTicket && (
              <Link href="/clients?tab=requests" onClick={onClose}>
                <Badge variant="warning-light" size="xs">
                  <Building2 className="w-3 h-3" />
                  Dept Req #{task.originTicket.ticketNumber} (
                  {task.originTicket.clientName})
                </Badge>
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedProject && (
              <Link
                href={`/projects/${selectedProject.id}`}
                onClick={onClose}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Open Project</span>
              </Link>
            )}

            {!task.githubIssueNumber && selectedProject?.githubRepo && (
              <Button
                type="button"
                variant="secondary"
                size="xs"
                disabled={pushingGh}
                onClick={handlePushGitHub}
              >
                <Send className="w-3 h-3" />
                <span>{pushingGh ? 'Pushing...' : 'Push to GitHub'}</span>
              </Button>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <div className="space-y-3.5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-title"
              className="text-xs font-medium text-text-primary"
            >
              Title <span aria-hidden="true">*</span>
            </label>
            <Input
              id="task-detail-title"
              name="title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-desc"
              className="text-xs font-medium text-text-primary"
            >
              Technical Description &amp; Context
            </label>
            <Textarea
              id="task-detail-desc"
              name="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add reproduction steps, architecture notes, or PR context..."
            />
          </div>
        </div>

        {/* Core Workflow Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-status"
              className="text-xs font-medium text-text-secondary flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5 text-primary" />
              Status
            </label>
            <Select
              id="task-detail-status"
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
            >
              {KANBAN_COLUMNS.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.title}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-priority"
              className="text-xs font-medium text-text-secondary flex items-center gap-1.5"
            >
              <Flag className="w-3.5 h-3.5 text-warning" />
              Priority
            </label>
            <Select
              id="task-detail-priority"
              name="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-type"
              className="text-xs font-medium text-text-secondary flex items-center gap-1.5"
            >
              <Tag className="w-3.5 h-3.5 text-success" />
              Type
            </label>
            <Select
              id="task-detail-type"
              name="type"
              value={type}
              onChange={(e) => setType(e.target.value as TaskType)}
            >
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
              <option value="FEATURE">Feature</option>
              <option value="CHORE">Infra / Chore</option>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-assignee"
              className="text-xs font-medium text-text-secondary flex items-center gap-1.5"
            >
              <User className="w-3.5 h-3.5 text-info" />
              Assignee
            </label>
            <Input
              id="task-detail-assignee"
              name="assignee"
              list="task-detail-assignees-list"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              placeholder="Unassigned"
            />
            <datalist id="task-detail-assignees-list">
              {knownAssignees.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Project, Milestone, Start & Due Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-project"
              className="text-xs font-medium text-text-secondary"
            >
              Project
            </label>
            <Select
              id="task-detail-project"
              name="projectId"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setMilestoneId('');
              }}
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
              htmlFor="task-detail-milestone"
              className="text-xs font-medium text-text-secondary"
            >
              Milestone
            </label>
            <Select
              id="task-detail-milestone"
              name="milestoneId"
              value={milestoneId}
              onChange={(e) => setMilestoneId(e.target.value)}
            >
              <option value="">No milestone</option>
              {availableMilestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-start"
              className="text-xs font-medium text-text-secondary flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-text-muted" />
              Start Date
            </label>
            <Input
              id="task-detail-start"
              name="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="task-detail-due"
              className="text-xs font-medium text-text-secondary flex items-center gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-danger" />
              Due Date
            </label>
            <Input
              id="task-detail-due"
              name="dueDate"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        {/* Labels */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="task-detail-labels"
            className="text-xs font-medium text-text-secondary"
          >
            Labels (comma separated)
          </label>
          <Input
            id="task-detail-labels"
            name="labels"
            type="text"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={labelsInput}
            onChange={(e) => setLabelsInput(e.target.value)}
            placeholder="bug, security, pwa"
          />
        </div>

        {/* Subtasks Checklist Section */}
        <div className="p-4 rounded-lg bg-surface-secondary border border-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-primary" />
              <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
                Subtasks Checklist
              </h3>
            </div>
            <span className="text-xs text-text-secondary font-mono">
              {completedSubtasks}/{totalSubtasks} completed ({progressPct}%)
            </span>
          </div>

          {totalSubtasks > 0 && (
            <div className="w-full h-1.5 rounded-full bg-surface border border-border-subtle overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
            {task.subtasks.map((st) => {
              const checkboxId = `subtask-modal-${st.id}`;
              return (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-surface border border-border"
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={st.completed}
                      onChange={(e) =>
                        onSubtaskToggled(task.id, st.id, e.target.checked)
                      }
                      className="w-4 h-4 rounded accent-primary cursor-pointer"
                    />
                    <label
                      htmlFor={checkboxId}
                      className={`text-xs cursor-pointer select-none truncate ${
                        st.completed
                          ? 'line-through text-text-muted'
                          : 'text-text-primary'
                      }`}
                    >
                      {st.title}
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSubtaskDeleted(task.id, st.id)}
                    aria-label={`Delete subtask ${st.title}`}
                    className="p-1 text-text-muted hover:text-danger rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <label htmlFor="new-subtask-input" className="sr-only">
              New subtask title
            </label>
            <Input
              id="new-subtask-input"
              inputSize="sm"
              type="text"
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleAddSubtask();
                }
              }}
              placeholder="Add acceptance criterion or task step..."
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAddSubtask}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </Button>
          </div>
        </div>

        {/* Attachments & Recorded Activity Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-surface-secondary border border-border space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-text-primary">
              <Paperclip className="w-3.5 h-3.5 text-text-secondary" />
              <span>Attachments &amp; References</span>
            </div>
            {originAttachments.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {originAttachments.map((att, idx) => (
                  <a
                    key={idx}
                    href={att}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface border border-border text-primary hover:underline font-mono text-[11px]"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Attachment {idx + 1}
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-text-secondary leading-relaxed">
                {task.originTicket
                  ? 'No files attached on origin department request.'
                  : 'Task-level binary uploads are not stored separately; files attach via Department Requests or external links in description.'}
              </p>
            )}
          </div>

          <div className="p-3 rounded-lg bg-surface-secondary border border-border space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-text-primary">
              <Clock className="w-3.5 h-3.5 text-text-secondary" />
              <span>Record Timestamps &amp; Sync</span>
            </div>
            <div className="text-[11px] text-text-secondary space-y-0.5">
              <p>
                Created:{' '}
                <span className="font-mono text-text-primary">
                  {format(new Date(task.createdAt), 'MMM d, yyyy h:mm a')}
                </span>
              </p>
              <p>
                Updated:{' '}
                <span className="font-mono text-text-primary">
                  {formatDistanceToNow(new Date(task.updatedAt), {
                    addSuffix: true,
                  })}
                </span>
              </p>
              <p>
                GitHub Sync:{' '}
                <span className="font-mono text-text-primary">
                  {task.githubSyncStatus || 'LOCAL'}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-danger">
                Delete permanently?
              </span>
              <Button
                type="button"
                variant="danger"
                size="xs"
                onClick={() => {
                  onTaskDeleted(task.id);
                  onClose();
                }}
              >
                Confirm Delete
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setConfirmDelete(false)}
              >
                Keep
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="destructive-soft"
              size="sm"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Task</span>
            </Button>
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
