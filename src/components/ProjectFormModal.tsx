'use client';

import React, { useEffect, useState } from 'react';
import { ClientDTO, GitHubAccountDTO, ProjectDTO } from '@/lib/types';
import { Modal } from '@/components/ui/overlays';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  project?: ProjectDTO | null;
  accounts: GitHubAccountDTO[];
  clients: ClientDTO[];
  onSaved: (project: ProjectDTO, isEdit: boolean) => Promise<void> | void;
}

export function ProjectFormModal({
  open,
  onClose,
  project,
  accounts,
  clients,
  onSaved,
}: ProjectFormModalProps) {
  const isEdit = Boolean(project);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#4F46E5');
  const [githubRepo, setGithubRepo] = useState('');
  const [githubAccountId, setGithubAccountId] = useState('');
  const [clientId, setClientId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (project) {
      setName(project.name);
      setDescription(project.description || '');
      setColor(project.color || '#4F46E5');
      setGithubRepo(project.githubRepo || '');
      setGithubAccountId(project.githubAccountId || '');
      setClientId(project.clientId || '');
    } else {
      setName('');
      setDescription('');
      setColor('#4F46E5');
      setGithubRepo('');
      setGithubAccountId('');
      setClientId('');
    }
  }, [open, project]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setFormError(null);

    try {
      const res = await fetch('/api/projects', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit && project ? { id: project.id } : {}),
          name: name.trim(),
          description: description.trim() || null,
          color,
          githubRepo: githubRepo.trim() || null,
          githubAccountId: githubAccountId || null,
          clientId: clientId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.project) {
        setFormError(data.error || 'Failed to save project.');
        return;
      }

      await onSaved(data.project, isEdit);
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save project.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Project · ${project?.name}` : 'Create Project'}
      subtitle="Link a GitHub repository, assign a PAT account, and set internal department or client scope"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="px-3 py-2 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger"
          >
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-3 flex flex-col gap-1.5">
            <label
              htmlFor="proj-form-name"
              className="text-xs font-medium text-text-primary"
            >
              Project Name <span aria-hidden="true">*</span>
            </label>
            <Input
              id="proj-form-name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Horizon Fleet Telemetry"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="proj-form-color"
              className="text-xs font-medium text-text-primary"
            >
              Accent
            </label>
            <input
              id="proj-form-color"
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-full rounded-lg bg-surface border border-border p-1 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="proj-form-repo"
            className="text-xs font-medium text-text-primary"
          >
            GitHub Repository (owner/repo)
          </label>
          <Input
            id="proj-form-repo"
            value={githubRepo}
            onChange={(e) => setGithubRepo(e.target.value)}
            placeholder="e.g., nexus-agency/horizon-telemetry"
            className="font-mono"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="proj-form-account"
              className="text-xs font-medium text-text-primary"
            >
              GitHub Account (PAT)
            </label>
            <Select
              id="proj-form-account"
              value={githubAccountId}
              onChange={(e) => setGithubAccountId(e.target.value)}
            >
              <option value="">None (Local Only)</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} (@{a.username})
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="proj-form-dept"
              className="text-xs font-medium text-text-primary"
            >
              Internal Department / Sponsor
            </label>
            <Select
              id="proj-form-dept"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
            >
              <option value="">Core Engineering / External Client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company || c.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="proj-form-desc"
            className="text-xs font-medium text-text-primary"
          >
            Description &amp; Objectives
          </label>
          <Textarea
            id="proj-form-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Project scope, external client WhatsApp contact reference (if applicable), or repository notes..."
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={saving}
          >
            {saving
              ? isEdit
                ? 'Saving...'
                : 'Creating...'
              : isEdit
              ? 'Save Changes'
              : 'Create Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
