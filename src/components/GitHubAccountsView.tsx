'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  GitHubAccountDTO,
  ProjectDTO,
  ClientDTO,
  TaskDTO,
} from '@/lib/types';
import {
  getRepoSyncMeta,
  healthToneToBadgeVariant,
} from '@/lib/workspace-helpers';
import {
  GitBranch,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  FolderGit2,
  Server,
  AlertTriangle,
} from 'lucide-react';
import { Modal } from '@/components/ui/overlays';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { format } from 'date-fns';

interface GitHubAccountsViewProps {
  accounts: GitHubAccountDTO[];
  projects: ProjectDTO[];
  tasks: TaskDTO[];
  clients: ClientDTO[];
  syncingAll: boolean;
  syncingProjectIds: Record<string, boolean>;
  syncErrors: Record<string, string>;
  mode?: 'accounts' | 'repositories';
  onSyncAll: () => Promise<void>;
  onSyncProject: (projectId: string) => Promise<void>;
  onOpenAddProject: () => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function GitHubAccountsView({
  accounts,
  projects,
  tasks,
  syncingAll,
  syncingProjectIds,
  syncErrors,
  mode = 'accounts',
  onSyncAll,
  onSyncProject,
  onOpenAddProject,
  onRefresh,
  onToast,
}: GitHubAccountsViewProps) {
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Add GitHub Account State
  const [accLabel, setAccLabel] = useState('');
  const [accUsername, setAccUsername] = useState('');
  const [accToken, setAccToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accLabel.trim() || !accToken.trim()) return;
    setSavingAccount(true);
    setAccountError(null);
    try {
      const res = await fetch('/api/github/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: accLabel.trim(),
          username: accUsername.trim(),
          token: accToken.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAccountError(data.error || 'Failed to save GitHub account.');
        return;
      }
      setAccLabel('');
      setAccUsername('');
      setAccToken('');
      setShowAddAccount(false);
      await onRefresh();
      onToast(
        data.verifiedLive
          ? `Connected verified GitHub account @${data.account.username}`
          : `Saved GitHub account "${data.account.label}"`,
        'success'
      );
    } catch (err: unknown) {
      setAccountError(
        err instanceof Error ? err.message : 'Unable to save account.'
      );
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeleteAccount = async (id: string) => {
    const res = await fetch(
      `/api/github/accounts?id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    setConfirmRemoveId(null);
    if (!res.ok) {
      onToast('Failed to remove GitHub account', 'error');
      return;
    }
    await onRefresh();
    onToast('GitHub account removed', 'info');
  };

  const handleUpdateProjectAccount = async (
    projectId: string,
    githubAccountId: string
  ) => {
    const res = await fetch('/api/projects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: projectId,
        githubAccountId: githubAccountId || null,
      }),
    });
    if (!res.ok) {
      onToast('Failed to update repository account routing', 'error');
      return;
    }
    await onRefresh();
    onToast('Updated repository PAT routing', 'success');
  };

  return (
    <div className="space-y-5">
      {/* Multi-Account GitHub PAT Vault */}
      {mode === 'accounts' && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-primary" />
                Multi-Account GitHub Vault (PAT Manager)
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Connect multiple GitHub Personal Access Tokens across personal
                and organization accounts. Full PAT secrets are masked on load.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={syncingAll}
                onClick={onSyncAll}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingAll ? 'animate-spin' : ''}`}
                />
                <span>{syncingAll ? 'Syncing...' : 'Sync All Repos'}</span>
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setAccountError(null);
                  setShowAddAccount(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Connect Account</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {accounts.map((acc) => {
              const isDemoSeed = acc.tokenMasked.startsWith('ghp_dem');
              const linkedProjects = projects.filter(
                (p) => p.githubAccountId === acc.id
              );
              const failedCount = linkedProjects.filter((p) =>
                Boolean(syncErrors[p.id])
              ).length;

              return (
                <Card
                  key={acc.id}
                  className="p-4 flex flex-col justify-between gap-3.5 bg-surface-secondary/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-primary-soft border border-primary/20 flex items-center justify-center text-primary font-semibold text-xs shrink-0">
                        @{acc.username.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-semibold text-text-primary truncate">
                          {acc.label}
                        </h3>
                        <p className="text-xs text-primary font-mono truncate">
                          @{acc.username}
                        </p>
                      </div>
                    </div>

                    {confirmRemoveId === acc.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => handleDeleteAccount(acc.id)}
                        >
                          Remove
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmRemoveId(null)}
                        >
                          Keep
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setConfirmRemoveId(acc.id)}
                        aria-label={`Remove ${acc.label}`}
                        className="text-text-muted hover:text-danger shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {isDemoSeed ? (
                      <Badge variant="warning-light" size="xs">
                        Seed Demo Token (LAN Sim)
                      </Badge>
                    ) : (
                      <Badge variant="success-light" size="xs">
                        <CheckCircle2 className="w-3 h-3" />
                        PAT Configured
                      </Badge>
                    )}
                    {failedCount > 0 && (
                      <Badge variant="destructive-light" size="xs">
                        <AlertTriangle className="w-3 h-3" />
                        {failedCount} Sync Failed
                      </Badge>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-2.5 border-t border-border text-xs">
                    <div className="flex items-center justify-between text-text-secondary">
                      <span>Masked PAT</span>
                      <span className="font-mono text-text-primary">
                        {acc.tokenMasked}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-text-secondary">
                      <span>Linked Repos</span>
                      <Badge variant="outline" size="xs">
                        {acc.projectCount ?? linkedProjects.length} repos
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-text-secondary">
                      <span>Last Sync</span>
                      <span className="font-mono text-[11px] text-text-primary">
                        {acc.lastSyncAt
                          ? format(new Date(acc.lastSyncAt), 'MMM d, h:mm a')
                          : 'Never synchronized'}
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </Card>
      )}

      {/* Repository Routing & Sync Matrix */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-success" />
              Repository Routing &amp; Synchronization Matrix
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Assign which GitHub account PAT authenticates each project
              repository and trigger manual syncs.
            </p>
          </div>

          <Button variant="secondary" size="sm" onClick={onOpenAddProject}>
            <Plus className="w-3.5 h-3.5" />
            <span>New Project / Repo</span>
          </Button>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Repository routing matrix"
          className="overflow-x-auto border border-border rounded-lg"
        >
          <table className="w-full min-w-[760px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-surface-secondary text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                <th className="py-2.5 px-4">Project</th>
                <th className="py-2.5 px-3">Repository</th>
                <th className="py-2.5 px-3">Routed PAT Account</th>
                <th className="py-2.5 px-3">Issues / Tasks</th>
                <th className="py-2.5 px-3">Sync Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs">
              {projects.map((proj) => {
                const pTasks = tasks.filter((t) => t.projectId === proj.id);
                const syncedCount = pTasks.filter((t) =>
                  Boolean(t.githubIssueNumber)
                ).length;
                const syncMeta = getRepoSyncMeta(proj, {
                  syncing: Boolean(syncingProjectIds[proj.id]),
                  error: syncErrors[proj.id] || null,
                });

                return (
                  <tr
                    key={proj.id}
                    className="hover:bg-surface-hover transition-colors"
                  >
                    <td className="py-2.5 px-4">
                      <Link
                        href={`/projects/${proj.id}`}
                        className="inline-flex items-center gap-2 font-medium text-text-primary hover:text-primary"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: proj.color }}
                        />
                        <span>{proj.name}</span>
                      </Link>
                    </td>

                    <td className="py-2.5 px-3 font-mono text-[11px] text-text-secondary">
                      {proj.githubRepo ? (
                        <span className="inline-flex items-center gap-1 text-text-primary">
                          <GitBranch className="w-3 h-3 text-primary" />
                          {proj.githubRepo}
                        </span>
                      ) : (
                        <span className="text-text-muted">Local only</span>
                      )}
                    </td>

                    <td className="py-2.5 px-3">
                      <Select
                        aria-label={`Routed GitHub account for ${proj.name}`}
                        selectSize="sm"
                        value={proj.githubAccountId || ''}
                        onChange={(e) =>
                          handleUpdateProjectAccount(proj.id, e.target.value)
                        }
                        className="w-48"
                      >
                        <option value="">Unassigned (Local Only)</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.label} (@{a.username})
                          </option>
                        ))}
                      </Select>
                    </td>

                    <td className="py-2.5 px-3 font-mono text-text-secondary">
                      {syncedCount} synced / {pTasks.length} tasks
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="space-y-0.5">
                        <Badge
                          variant={healthToneToBadgeVariant(syncMeta.tone)}
                          size="xs"
                        >
                          {syncMeta.label}
                        </Badge>
                        {proj.lastSyncedAt && syncMeta.state === 'SYNCED' && (
                          <p className="text-[10px] font-mono text-text-muted">
                            {format(
                              new Date(proj.lastSyncedAt),
                              'MMM d, h:mm a'
                            )}
                          </p>
                        )}
                        {syncMeta.state === 'FAILED' && (
                          <p className="text-[10px] text-danger line-clamp-1 max-w-[180px]">
                            {syncMeta.detail}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-4 text-right">
                      {proj.githubRepo ? (
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={Boolean(syncingProjectIds[proj.id])}
                          onClick={() => onSyncProject(proj.id)}
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${
                              syncingProjectIds[proj.id] ? 'animate-spin' : ''
                            }`}
                          />
                          <span>
                            {syncingProjectIds[proj.id] ? 'Syncing' : 'Sync'}
                          </span>
                        </Button>
                      ) : (
                        <Link href={`/projects/${proj.id}`}>
                          <Button variant="ghost" size="xs">
                            Configure
                          </Button>
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Host Environment Note */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-success-soft border border-success/25 text-success">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-text-primary">
              Dell PowerEdge R750 LAN Host
            </h3>
            <p className="text-xs text-text-secondary">
              Running locally with SQLite persistence (PostgreSQL schema ready
              for future deployment). Outbound GitHub sync runs per repository
              via assigned PATs; seed demo tokens run in local simulation mode.
            </p>
          </div>
        </div>
        <Badge variant="success-light" size="sm">
          Private LAN Mode
        </Badge>
      </Card>

      {/* Connect Account Modal */}
      <Modal
        open={showAddAccount}
        onClose={() => setShowAddAccount(false)}
        title="Connect GitHub Account"
        subtitle="Add a Personal Access Token (PAT) for personal, team, or client GitHub organization routing"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          {accountError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger"
            >
              {accountError}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="gh-acc-label"
              className="text-xs font-medium text-text-primary"
            >
              Account Label <span aria-hidden="true">*</span>
            </label>
            <Input
              id="gh-acc-label"
              name="label"
              type="text"
              required
              autoFocus
              value={accLabel}
              onChange={(e) => setAccLabel(e.target.value)}
              placeholder="e.g., Personal GitHub, Agency Org, Client Account"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="gh-acc-username"
              className="text-xs font-medium text-text-primary"
            >
              GitHub Username / Handle (optional — auto-detected for live PATs)
            </label>
            <Input
              id="gh-acc-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={accUsername}
              onChange={(e) => setAccUsername(e.target.value)}
              placeholder="e.g., octocat"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="gh-acc-token"
                className="text-xs font-medium text-text-primary"
              >
                Personal Access Token (PAT) <span aria-hidden="true">*</span>
              </label>
              <button
                type="button"
                aria-pressed={showToken}
                aria-label={showToken ? 'Hide token' : 'Show token'}
                aria-describedby="pat-unmask-warning"
                onClick={() => setShowToken((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                {showToken ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" /> Show
                  </>
                )}
              </button>
            </div>
            <span id="pat-unmask-warning" className="sr-only">
              Warning: toggling this will display your token on the screen.
            </span>
            <Input
              id="gh-acc-token"
              name="token"
              type={showToken ? 'text' : 'password'}
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={accToken}
              onChange={(e) => setAccToken(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
              className="font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAddAccount(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={savingAccount}
            >
              {savingAccount ? 'Verifying & Saving...' : 'Save GitHub Account'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
