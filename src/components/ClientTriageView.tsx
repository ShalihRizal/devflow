'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ClientTicketDTO,
  ClientDTO,
  ProjectDTO,
  TaskDTO,
  TicketStatus,
  TicketType,
  TicketVisibility,
  Severity,
} from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MetricCard } from '@/components/ui/cards';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, SearchInput, Select, Textarea } from '@/components/ui/input';
import { Modal, ConfirmDialog } from '@/components/ui/overlays';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import { EmptyState } from '@/components/ui/feedback';
import {
  Building2,
  ExternalLink,
  Copy,
  Check,
  ArrowUpRight,
  GitBranch,
  Plus,
  Bug,
  Sparkles,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Lock,
  Globe,
  CheckCircle2,
  XCircle,
  MessageCircleQuestion,
  RotateCcw,
  Pencil,
  Trash2,
  Inbox,
  Clock,
  ArrowUpDown,
  FolderKanban,
  Send,
} from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';

export type DepartmentHubTab = 'hub' | 'portals' | 'requests' | 'history';
type TriageQueueFilter =
  | 'ACTIVE'
  | 'UNREVIEWED'
  | 'NEEDS_INFO'
  | 'ACCEPTED'
  | 'PROMOTED'
  | 'REJECTED'
  | 'ALL';

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

interface ClientTriageViewProps {
  activeTab: DepartmentHubTab;
  tickets: ClientTicketDTO[];
  clients: ClientDTO[];
  projects: ProjectDTO[];
  tasks: TaskDTO[];
  initialTicketId?: string | null;
  initialDeptId?: string | null;
  onSelectTask: (task: TaskDTO) => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, variant?: 'success' | 'error' | 'info') => void;
}

export function ClientTriageView({
  activeTab,
  tickets,
  clients,
  projects,
  tasks,
  initialTicketId = null,
  initialDeptId = null,
  onSelectTask,
  onRefresh,
  onToast,
}: ClientTriageViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);

  // Add / Edit Department Modal
  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState<ClientDTO | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptCompany, setDeptCompany] = useState('');
  const [deptEmail, setDeptEmail] = useState('');
  const [deptKey, setDeptKey] = useState('');
  const [savingDept, setSavingDept] = useState(false);
  const [deptError, setDeptError] = useState<string | null>(null);
  const [deleteDeptTarget, setDeleteDeptTarget] = useState<ClientDTO | null>(
    null
  );

  // Triage Queue Filters
  const [queueFilter, setQueueFilter] = useState<TriageQueueFilter>('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDeptId, setFilterDeptId] = useState(initialDeptId || 'ALL');
  const [filterProjectId, setFilterProjectId] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [filterPriority, setFilterPriority] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [filterDateRange, setFilterDateRange] = useState('ALL');

  // Separated Communication Composer per ticket
  const [composerTicketId, setComposerTicketId] = useState<string | null>(null);
  const [composerVisibility, setComposerVisibility] = useState<
    'DEPARTMENT_VISIBLE' | 'INTERNAL_ONLY'
  >('DEPARTMENT_VISIBLE');
  const [composerMessage, setComposerMessage] = useState('');
  const [postingUpdate, setPostingUpdate] = useState(false);

  // Decision Modal (Reject or Request Clarification requiring explanation)
  const [decisionModal, setDecisionModal] = useState<{
    ticket: ClientTicketDTO;
    mode: 'REJECT' | 'REQUEST_CLARIFICATION';
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Engineer drafts for inline editing
  const [engineerDrafts, setEngineerDrafts] = useState<Record<string, string>>(
    {}
  );

  // History Table sorting
  const [historyFilter, setHistoryFilter] = useState<'ARCHIVE' | 'ALL'>(
    'ARCHIVE'
  );
  const [historySortKey, setHistorySortKey] = useState<
    'ticketNumber' | 'title' | 'department' | 'status' | 'updatedAt'
  >('updatedAt');
  const [historySortDir, setHistorySortDir] = useState<
    'ascending' | 'descending'
  >('descending');

  React.useEffect(() => {
    if (initialDeptId) setFilterDeptId(initialDeptId);
  }, [initialDeptId]);

  React.useEffect(() => {
    if (initialTicketId) {
      setQueueFilter('ALL');
    }
  }, [initialTicketId]);

  const copyPortalUrl = (accessKey: string) => {
    const url = `${window.location.origin}/portal?key=${encodeURIComponent(
      accessKey
    )}`;
    navigator.clipboard.writeText(url);
    setCopiedKey(accessKey);
    onToast('Department portal URL copied', 'info');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const openAddDept = () => {
    setEditingDept(null);
    setDeptName('');
    setDeptCompany('');
    setDeptEmail('');
    setDeptKey('');
    setDeptError(null);
    setShowDeptModal(true);
  };

  const openEditDept = (dept: ClientDTO) => {
    setEditingDept(dept);
    setDeptName(dept.name);
    setDeptCompany(dept.company || '');
    setDeptEmail(dept.email || '');
    setDeptKey(dept.accessKey);
    setDeptError(null);
    setShowDeptModal(true);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    setSavingDept(true);
    setDeptError(null);
    try {
      const isEdit = Boolean(editingDept);
      const res = await fetch('/api/clients', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit && editingDept ? { id: editingDept.id } : {}),
          name: deptName.trim(),
          company: deptCompany.trim() || null,
          email: deptEmail.trim() || null,
          ...(deptKey.trim() ? { accessKey: deptKey.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeptError(data.error || 'Failed to save department.');
        return;
      }
      setShowDeptModal(false);
      await onRefresh();
      onToast(
        isEdit ? 'Department updated' : 'Department portal registered',
        'success'
      );
    } finally {
      setSavingDept(false);
    }
  };

  const handleDeleteDept = async () => {
    if (!deleteDeptTarget) return;
    const res = await fetch(
      `/api/clients?id=${encodeURIComponent(deleteDeptTarget.id)}`,
      { method: 'DELETE' }
    );
    setDeleteDeptTarget(null);
    if (!res.ok) {
      onToast('Failed to remove department', 'error');
      return;
    }
    await onRefresh();
    onToast('Department removed', 'info');
  };

  const patchTicket = async (
    payload: Record<string, unknown>,
    successMsg?: string
  ) => {
    const res = await fetch('/api/portal/tickets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      onToast(data.error || 'Failed to update department request', 'error');
      return false;
    }
    if (data.warning) {
      onToast(data.warning, 'info');
    } else if (successMsg) {
      onToast(successMsg, 'success');
    }
    await onRefresh();
    return true;
  };

  const handlePromote = async (ticket: ClientTicketDTO, pushToGitHub: boolean) => {
    setConvertingId(ticket.id);
    try {
      await patchTicket(
        {
          id: ticket.id,
          action: 'CONVERT_TO_TASK',
          pushToGitHub,
          assignedEngineer:
            engineerDrafts[ticket.id] ?? ticket.assignedEngineer ?? undefined,
        },
        pushToGitHub
          ? `Promoted Req #${ticket.ticketNumber} to board & pushed GitHub issue`
          : `Promoted Req #${ticket.ticketNumber} to engineering task`
      );
    } finally {
      setConvertingId(null);
    }
  };

  const handlePostNote = async (ticketId: string) => {
    if (!composerMessage.trim()) return;
    setPostingUpdate(true);
    try {
      const ok = await patchTicket(
        {
          id: ticketId,
          action: 'ADD_UPDATE',
          updateVisibility: composerVisibility,
          message: composerMessage.trim(),
        },
        composerVisibility === 'INTERNAL_ONLY'
          ? 'Saved internal engineering note (hidden from portal)'
          : 'Posted department-visible update'
      );
      if (ok) {
        setComposerMessage('');
        setComposerTicketId(null);
      }
    } finally {
      setPostingUpdate(false);
    }
  };

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal || !decisionReason.trim()) return;
    setSubmittingDecision(true);
    try {
      const ok = await patchTicket(
        {
          id: decisionModal.ticket.id,
          action: decisionModal.mode,
          decisionReason: decisionReason.trim(),
        },
        decisionModal.mode === 'REJECT'
          ? `Declined Req #${decisionModal.ticket.ticketNumber}`
          : `Requested clarification on Req #${decisionModal.ticket.ticketNumber}`
      );
      if (ok) {
        setDecisionModal(null);
        setDecisionReason('');
      }
    } finally {
      setSubmittingDecision(false);
    }
  };

  // Real operational counts
  const awaitingTriageCount = tickets.filter(
    (t) => t.status === 'OPEN' || t.status === 'NEEDS_INFO'
  ).length;
  const acceptedReviewCount = tickets.filter(
    (t) => t.status === 'IN_REVIEW'
  ).length;
  const inProgressCount = tickets.filter(
    (t) => t.status === 'IN_PROGRESS' || t.status === 'READY_FOR_QA'
  ).length;
  const resolvedCount = tickets.filter(
    (t) => t.status === 'RESOLVED' || t.status === 'CLOSED'
  ).length;
  const rejectedCount = tickets.filter((t) => t.status === 'REJECTED').length;

  const filteredQueueTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    return tickets.filter((t) => {
      if (initialTicketId && queueFilter === 'ALL' && t.id === initialTicketId) {
        return true;
      }
      if (
        queueFilter === 'ACTIVE' &&
        ['RESOLVED', 'REJECTED', 'CLOSED'].includes(t.status)
      ) {
        return false;
      }
      if (queueFilter === 'UNREVIEWED' && t.status !== 'OPEN') return false;
      if (queueFilter === 'NEEDS_INFO' && t.status !== 'NEEDS_INFO') {
        return false;
      }
      if (queueFilter === 'ACCEPTED' && t.status !== 'IN_REVIEW') return false;
      if (queueFilter === 'PROMOTED' && !t.convertedTaskId) return false;
      if (queueFilter === 'REJECTED' && t.status !== 'REJECTED') return false;

      if (filterDeptId !== 'ALL' && t.clientId !== filterDeptId) return false;
      if (filterProjectId !== 'ALL' && t.projectId !== filterProjectId) {
        return false;
      }
      if (filterType !== 'ALL' && t.type !== filterType) return false;
      if (filterPriority !== 'ALL' && t.severity !== filterPriority) {
        return false;
      }
      if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;

      if (filterDateRange !== 'ALL') {
        const ageMs = nowMs - new Date(t.createdAt).getTime();
        if (filterDateRange === '24H' && ageMs > 24 * 3600 * 1000) return false;
        if (filterDateRange === '7D' && ageMs > 7 * 24 * 3600 * 1000) {
          return false;
        }
        if (filterDateRange === '30D' && ageMs > 30 * 24 * 3600 * 1000) {
          return false;
        }
      }

      if (q) {
        const hit =
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.client?.company || t.client?.name || '').toLowerCase().includes(q) ||
          (t.project?.name || '').toLowerCase().includes(q) ||
          (t.assignedEngineer || '').toLowerCase().includes(q) ||
          String(t.ticketNumber).includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    tickets,
    initialTicketId,
    queueFilter,
    filterDeptId,
    filterProjectId,
    filterType,
    filterPriority,
    filterStatus,
    filterDateRange,
    searchQuery,
  ]);

  const sortedHistoryTickets = useMemo(() => {
    const base =
      historyFilter === 'ARCHIVE'
        ? tickets.filter((t) =>
            ['RESOLVED', 'REJECTED', 'CLOSED'].includes(t.status)
          )
        : tickets;
    const factor = historySortDir === 'ascending' ? 1 : -1;
    return [...base].sort((a, b) => {
      switch (historySortKey) {
        case 'ticketNumber':
          return factor * (a.ticketNumber - b.ticketNumber);
        case 'title':
          return factor * collator.compare(a.title, b.title);
        case 'department':
          return (
            factor *
            collator.compare(
              a.client?.company || a.client?.name || '',
              b.client?.company || b.client?.name || ''
            )
          );
        case 'status':
          return factor * collator.compare(a.status, b.status);
        case 'updatedAt':
        default:
          return (
            factor *
            (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime())
          );
      }
    });
  }, [tickets, historyFilter, historySortKey, historySortDir]);

  const toggleHistorySort = (
    key: 'ticketNumber' | 'title' | 'department' | 'status' | 'updatedAt'
  ) => {
    if (historySortKey === key) {
      setHistorySortDir((d) =>
        d === 'ascending' ? 'descending' : 'ascending'
      );
    } else {
      setHistorySortKey(key);
      setHistorySortDir('ascending');
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. DEPARTMENT OVERVIEW TAB */}
      {activeTab === 'hub' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <MetricCard
              label="Total Departments"
              value={clients.length}
              helper={`${projects.filter((p) => p.clientId).length} mapped systems`}
              icon={<Building2 className="w-4 h-4" />}
              accentClass="text-primary"
              href="/clients?tab=portals"
            />
            <MetricCard
              label="Awaiting Triage / Clarification"
              value={awaitingTriageCount}
              helper={`${acceptedReviewCount} accepted in review`}
              icon={<Inbox className="w-4 h-4" />}
              accentClass={
                awaitingTriageCount > 0 ? 'text-warning' : 'text-info'
              }
              href="/clients?tab=requests"
            />
            <MetricCard
              label="In Engineering Progress"
              value={inProgressCount}
              helper={`${tickets.filter((t) => Boolean(t.convertedTaskId)).length} promoted to tasks`}
              icon={<Clock className="w-4 h-4" />}
              accentClass="text-info"
              href="/clients?tab=requests"
            />
            <MetricCard
              label="Resolved & Archived"
              value={resolvedCount}
              helper={`${rejectedCount} declined · ${tickets.length} total requests`}
              icon={<CheckCircle2 className="w-4 h-4" />}
              accentClass="text-success"
              href="/clients?tab=history"
            />
          </div>

          {/* Department Request Distribution Table */}
          <Card className="overflow-hidden">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-border-subtle py-3.5">
              <div>
                <CardTitle>Department Request Distribution</CardTitle>
                <p className="text-xs text-text-secondary mt-0.5">
                  Request intake volumes across internal company departments
                  (external clients remain on WhatsApp)
                </p>
              </div>
              <Button variant="primary" size="xs" onClick={openAddDept}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Department</span>
              </Button>
            </CardHeader>

            <div
              tabIndex={0}
              role="region"
              aria-label="Department request distribution"
              className="overflow-x-auto"
            >
              <table className="w-full min-w-[740px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-surface-secondary text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                    <th className="py-2.5 px-4">Department</th>
                    <th className="py-2.5 px-3">Linked Projects</th>
                    <th className="py-2.5 px-3">Open / Triage</th>
                    <th className="py-2.5 px-3">In Progress / QA</th>
                    <th className="py-2.5 px-3">Resolved</th>
                    <th className="py-2.5 px-3">Latest Activity</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-xs">
                  {clients.map((dept) => {
                    const deptTickets = tickets.filter(
                      (t) => t.clientId === dept.id
                    );
                    const deptProjs = projects.filter(
                      (p) => p.clientId === dept.id
                    );
                    const openCnt = deptTickets.filter((t) =>
                      ['OPEN', 'IN_REVIEW', 'NEEDS_INFO'].includes(t.status)
                    ).length;
                    const activeCnt = deptTickets.filter((t) =>
                      ['IN_PROGRESS', 'READY_FOR_QA'].includes(t.status)
                    ).length;
                    const doneCnt = deptTickets.filter((t) =>
                      ['RESOLVED', 'CLOSED'].includes(t.status)
                    ).length;
                    const latestTs =
                      deptTickets.length > 0
                        ? Math.max(
                            ...deptTickets.map((t) =>
                              new Date(t.updatedAt).getTime()
                            )
                          )
                        : null;

                    return (
                      <tr
                        key={dept.id}
                        className="hover:bg-surface-hover transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-text-primary">
                            {dept.company || dept.name}
                          </div>
                          <div className="text-[11px] text-text-secondary">
                            {dept.name}
                            {dept.email ? ` · ${dept.email}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          {deptProjs.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {deptProjs.map((p) => (
                                <Link
                                  key={p.id}
                                  href={`/projects/${p.id}`}
                                  className="text-[11px] px-1.5 py-0.5 rounded bg-surface-secondary border border-border text-text-primary hover:text-primary"
                                >
                                  {p.name}
                                </Link>
                              ))}
                            </div>
                          ) : (
                            <span className="text-text-muted">None mapped</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-warning font-medium">
                          {openCnt}
                        </td>
                        <td className="py-3 px-3 font-mono text-primary font-medium">
                          {activeCnt}
                        </td>
                        <td className="py-3 px-3 font-mono text-success font-medium">
                          {doneCnt}
                        </td>
                        <td className="py-3 px-3 text-text-secondary">
                          {latestTs
                            ? formatDistanceToNow(new Date(latestTs), {
                                addSuffix: true,
                              })
                            : 'No requests yet'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/clients?tab=requests&dept=${encodeURIComponent(
                                dept.id
                              )}`}
                            >
                              <Button variant="secondary" size="xs">
                                Triage ({deptTickets.length})
                              </Button>
                            </Link>
                            <a
                              href={`/portal?key=${encodeURIComponent(
                                dept.accessKey
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Button variant="ghost" size="xs">
                                Portal
                                <ExternalLink className="w-3 h-3" />
                              </Button>
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* 2. DEPARTMENT PORTALS TAB */}
      {(activeTab === 'portals' || activeTab === 'hub') && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-text-primary flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                Department Portals &amp; LAN Access Links
              </h2>
              <p className="text-xs text-text-secondary mt-0.5">
                Configure internal department portals for direct bug reports
                and feature intake. External clients remain on WhatsApp outside
                this portal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/portal" target="_blank" rel="noreferrer">
                <Button variant="secondary" size="sm">
                  <span>Open Department Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Button>
              </Link>
              <Button variant="primary" size="sm" onClick={openAddDept}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Department</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {clients.map((dept) => {
              const deptProjects = projects.filter(
                (p) => p.clientId === dept.id
              );
              const deptTickets = tickets.filter((t) => t.clientId === dept.id);
              const isCopied = copiedKey === dept.accessKey;

              return (
                <Card
                  key={dept.id}
                  className="p-4 flex flex-col justify-between gap-3 bg-surface-secondary/40"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-text-primary truncate">
                          {dept.company || dept.name}
                        </h3>
                        <p className="text-xs text-text-secondary truncate">
                          Contact: {dept.name}
                          {dept.email ? ` · ${dept.email}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${dept.company || dept.name}`}
                          onClick={() => openEditDept(dept)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${dept.company || dept.name}`}
                          onClick={() => setDeleteDeptTarget(dept)}
                          className="text-text-muted hover:text-danger"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-mono px-2 py-0.5 rounded bg-surface border border-border text-primary">
                        {dept.accessKey}
                      </span>
                      <Badge variant="outline" size="xs">
                        {deptTickets.length} requests
                      </Badge>
                    </div>

                    {deptProjects.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {deptProjects.map((cp) => (
                          <Link key={cp.id} href={`/projects/${cp.id}`}>
                            <Badge variant="secondary" size="xs">
                              {cp.name}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2.5 border-t border-border-subtle">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      className="flex-1"
                      onClick={() => copyPortalUrl(dept.accessKey)}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-success" />
                          <span>Copied URL</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Department Link</span>
                        </>
                      )}
                    </Button>
                    <a
                      href={`/portal?key=${encodeURIComponent(dept.accessKey)}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open portal for ${dept.company || dept.name}`}
                    >
                      <Button variant="ghost" size="icon-sm">
                        <ExternalLink className="w-3.5 h-3.5 text-primary" />
                      </Button>
                    </a>
                  </div>
                </Card>
              );
            })}
          </div>
        </Card>
      )}

      {/* 3. INCOMING REQUESTS / TRIAGE QUEUE */}
      {(activeTab === 'requests' || activeTab === 'hub') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ACTIVE', label: 'All Active' },
                  {
                    id: 'UNREVIEWED',
                    label: `Unreviewed (${
                      tickets.filter((t) => t.status === 'OPEN').length
                    })`,
                  },
                  {
                    id: 'NEEDS_INFO',
                    label: `Needs Info (${
                      tickets.filter((t) => t.status === 'NEEDS_INFO').length
                    })`,
                  },
                  {
                    id: 'ACCEPTED',
                    label: `In Review (${acceptedReviewCount})`,
                  },
                  {
                    id: 'PROMOTED',
                    label: `Promoted (${
                      tickets.filter((t) => Boolean(t.convertedTaskId)).length
                    })`,
                  },
                  {
                    id: 'REJECTED',
                    label: `Rejected (${rejectedCount})`,
                  },
                  { id: 'ALL', label: `All (${tickets.length})` },
                ] as { id: TriageQueueFilter; label: string }[]
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={queueFilter === chip.id}
                  onClick={() => setQueueFilter(chip.id)}
                  className={`px-2.5 h-7 rounded-md text-xs font-medium border transition-colors ${
                    queueFilter === chip.id
                      ? 'bg-primary-soft text-primary border-primary/30'
                      : 'bg-surface border-border text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Criteria Triage Filter Bar */}
          <search className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-surface border border-border">
            <SearchInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onClear={() => setSearchQuery('')}
              placeholder="Search #req, title, dept, engineer..."
              className="w-full sm:w-56"
            />
            <Select
              aria-label="Filter by department"
              selectSize="sm"
              value={filterDeptId}
              onChange={(e) => setFilterDeptId(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Departments</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company || c.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by project"
              selectSize="sm"
              value={filterProjectId}
              onChange={(e) => setFilterProjectId(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by category"
              selectSize="sm"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Categories</option>
              <option value="BUG">Bug Report</option>
              <option value="FEATURE_REQUEST">Feature Request</option>
              <option value="CHANGE_REQUEST">Change Request</option>
              <option value="GENERAL_INQUIRY">Inquiry</option>
            </Select>
            <Select
              aria-label="Filter by priority"
              selectSize="sm"
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Priorities</option>
              <option value="BLOCKER">Blocker</option>
              <option value="HIGH">High</option>
              <option value="NORMAL">Normal</option>
              <option value="LOW">Low</option>
            </Select>
            <Select
              aria-label="Filter by status"
              selectSize="sm"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="NEEDS_INFO">Needs Clarification</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="READY_FOR_QA">Ready for QA</option>
              <option value="RESOLVED">Resolved</option>
              <option value="REJECTED">Rejected</option>
              <option value="CLOSED">Closed</option>
            </Select>
            <Select
              aria-label="Filter by submission window"
              selectSize="sm"
              value={filterDateRange}
              onChange={(e) => setFilterDateRange(e.target.value)}
              className="w-auto"
            >
              <option value="ALL">Any Date</option>
              <option value="24H">Last 24h</option>
              <option value="7D">Last 7 days</option>
              <option value="30D">Last 30 days</option>
            </Select>
          </search>

          {filteredQueueTickets.length === 0 ? (
            <EmptyState
              icon={<Inbox className="w-5 h-5" />}
              title="No requests match this triage filter"
              description="Adjust your queue filter or view Request History."
            />
          ) : (
            <div className="space-y-3.5">
              {filteredQueueTickets.map((ticket) => {
                const isHighlighted = initialTicketId === ticket.id;
                const linkedTaskObj = ticket.convertedTaskId
                  ? tasks.find((t) => t.id === ticket.convertedTaskId) || null
                  : null;
                const currentEngineer =
                  engineerDrafts[ticket.id] ?? ticket.assignedEngineer ?? '';
                const updates = ticket.updates || [];

                return (
                  <Card
                    key={ticket.id}
                    className={`p-5 space-y-4 ${
                      isHighlighted ? 'ring-2 ring-primary/50 border-primary' : ''
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5 flex-1 min-w-[260px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-surface-secondary border border-border text-primary">
                            Req #{ticket.ticketNumber}
                          </span>
                          <PriorityIndicator priority={ticket.severity} compact />
                          <StatusBadge status={ticket.status} size="xs" />
                          <Badge variant="outline" size="xs">
                            {ticket.type === 'BUG' ? (
                              <Bug className="w-3 h-3 text-danger" />
                            ) : ticket.type === 'FEATURE_REQUEST' ? (
                              <Sparkles className="w-3 h-3 text-primary" />
                            ) : (
                              <FileText className="w-3 h-3 text-warning" />
                            )}
                            {ticket.type.replace(/_/g, ' ')}
                          </Badge>
                          <Badge
                            variant={
                              ticket.visibility === 'SHARED'
                                ? 'info-light'
                                : 'secondary'
                            }
                            size="xs"
                          >
                            {ticket.visibility === 'SHARED' ? (
                              <>
                                <Globe className="w-2.5 h-2.5" />
                                Shared Workspace
                              </>
                            ) : (
                              <>
                                <Lock className="w-2.5 h-2.5" />
                                Dept Only
                              </>
                            )}
                          </Badge>
                          <span className="text-[11px] text-text-muted font-mono">
                            {format(
                              new Date(ticket.createdAt),
                              'MMM d, yyyy h:mm a'
                            )}
                          </span>
                        </div>

                        <h3 className="text-sm font-semibold text-text-primary">
                          {ticket.title}
                        </h3>
                        <p className="text-xs text-text-secondary leading-relaxed whitespace-pre-line">
                          {ticket.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-text-secondary pt-0.5">
                          <span>
                            From:{' '}
                            <strong className="text-text-primary">
                              {ticket.client?.company || ticket.client?.name}
                            </strong>{' '}
                            ({ticket.client?.name}
                            {ticket.client?.email
                              ? ` · ${ticket.client.email}`
                              : ''}
                            )
                          </span>
                          <Link
                            href={`/projects/${ticket.projectId}`}
                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                          >
                            <FolderKanban className="w-3 h-3" />
                            <span>{ticket.project?.name}</span>
                          </Link>
                        </div>
                      </div>

                      {/* Right Triage Controls Column */}
                      <div className="w-full lg:w-72 space-y-2.5 p-3 rounded-lg bg-surface-secondary border border-border shrink-0">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label
                              htmlFor={`triage-status-${ticket.id}`}
                              className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block mb-1"
                            >
                              Status
                            </label>
                            <Select
                              id={`triage-status-${ticket.id}`}
                              selectSize="sm"
                              value={ticket.status}
                              onChange={(e) =>
                                patchTicket({
                                  id: ticket.id,
                                  status: e.target.value as TicketStatus,
                                })
                              }
                            >
                              <option value="OPEN">Open</option>
                              <option value="IN_REVIEW">In Review</option>
                              <option value="NEEDS_INFO">
                                Needs Clarification
                              </option>
                              <option value="IN_PROGRESS">In Progress</option>
                              <option value="READY_FOR_QA">Ready for QA</option>
                              <option value="RESOLVED">Resolved</option>
                              <option value="REJECTED">Rejected</option>
                              <option value="CLOSED">Closed</option>
                            </Select>
                          </div>

                          <div>
                            <label
                              htmlFor={`triage-sev-${ticket.id}`}
                              className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block mb-1"
                            >
                              Priority
                            </label>
                            <Select
                              id={`triage-sev-${ticket.id}`}
                              selectSize="sm"
                              value={ticket.severity}
                              onChange={(e) =>
                                patchTicket({
                                  id: ticket.id,
                                  severity: e.target.value as Severity,
                                })
                              }
                            >
                              <option value="LOW">Low</option>
                              <option value="NORMAL">Normal</option>
                              <option value="HIGH">High</option>
                              <option value="BLOCKER">Blocker</option>
                            </Select>
                          </div>

                          <div>
                            <label
                              htmlFor={`triage-proj-${ticket.id}`}
                              className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block mb-1"
                            >
                              Project
                            </label>
                            <Select
                              id={`triage-proj-${ticket.id}`}
                              selectSize="sm"
                              value={ticket.projectId}
                              onChange={(e) =>
                                patchTicket(
                                  {
                                    id: ticket.id,
                                    projectId: e.target.value,
                                  },
                                  'Reassigned request project'
                                )
                              }
                            >
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </Select>
                          </div>

                          <div>
                            <label
                              htmlFor={`triage-vis-${ticket.id}`}
                              className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block mb-1"
                            >
                              Visibility
                            </label>
                            <Select
                              id={`triage-vis-${ticket.id}`}
                              selectSize="sm"
                              value={ticket.visibility}
                              onChange={(e) =>
                                patchTicket(
                                  {
                                    id: ticket.id,
                                    visibility: e.target.value as TicketVisibility,
                                  },
                                  'Updated request visibility scope'
                                )
                              }
                            >
                              <option value="DEPARTMENT">Dept Only</option>
                              <option value="SHARED">Shared</option>
                            </Select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`triage-eng-${ticket.id}`}
                            className="text-[10px] font-semibold uppercase tracking-wider text-text-muted block mb-1"
                          >
                            Assigned Engineer
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              id={`triage-eng-${ticket.id}`}
                              inputSize="sm"
                              value={currentEngineer}
                              onChange={(e) =>
                                setEngineerDrafts((prev) => ({
                                  ...prev,
                                  [ticket.id]: e.target.value,
                                }))
                              }
                              placeholder="Alex (Lead)"
                            />
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() =>
                                patchTicket(
                                  {
                                    id: ticket.id,
                                    assignedEngineer: currentEngineer.trim() || null,
                                  },
                                  'Saved responsible engineer'
                                )
                              }
                            >
                              Assign
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Explicit Decision Callout if present */}
                    {ticket.decisionReason && (
                      <div className="px-3 py-2 rounded-md bg-surface-secondary border border-border text-xs text-text-secondary">
                        <strong className="text-text-primary">
                          Recorded Triage Decision / Note:{' '}
                        </strong>
                        {ticket.decisionReason}
                      </div>
                    )}

                    {/* Triage Decisions + Promotion Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-subtle">
                      <div className="flex flex-wrap items-center gap-2">
                        {!['REJECTED', 'CLOSED', 'RESOLVED'].includes(
                          ticket.status
                        ) && (
                          <>
                            {ticket.status === 'OPEN' && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="xs"
                                onClick={() =>
                                  patchTicket(
                                    { id: ticket.id, action: 'ACCEPT' },
                                    `Accepted Req #${ticket.ticketNumber}`
                                  )
                                }
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                <span>Accept Request</span>
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() => {
                                setDecisionModal({
                                  ticket,
                                  mode: 'REQUEST_CLARIFICATION',
                                });
                                setDecisionReason('');
                              }}
                            >
                              <MessageCircleQuestion className="w-3.5 h-3.5 text-warning" />
                              <span>Request Clarification</span>
                            </Button>
                            <Button
                              type="button"
                              variant="destructive-soft"
                              size="xs"
                              onClick={() => {
                                setDecisionModal({ ticket, mode: 'REJECT' });
                                setDecisionReason('');
                              }}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </Button>
                          </>
                        )}

                        {['REJECTED', 'CLOSED'].includes(ticket.status) && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={() =>
                              patchTicket(
                                { id: ticket.id, action: 'REOPEN' },
                                `Reopened Req #${ticket.ticketNumber}`
                              )
                            }
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reopen Request</span>
                          </Button>
                        )}
                      </div>

                      <div>
                        {ticket.convertedTask ? (
                          <div className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-lg bg-success-soft border border-success/25 text-xs">
                            <span className="font-medium text-success">
                              Linked Engineering Task:
                            </span>
                            {linkedTaskObj ? (
                              <button
                                type="button"
                                onClick={() => onSelectTask(linkedTaskObj)}
                                className="font-medium text-text-primary hover:text-primary underline"
                              >
                                {ticket.convertedTask.title}
                              </button>
                            ) : (
                              <span className="font-medium text-text-primary">
                                {ticket.convertedTask.title}
                              </span>
                            )}
                            <StatusBadge
                              status={ticket.convertedTask.status}
                              size="xs"
                            />
                            {ticket.convertedTask.githubIssueNumber && (
                              <a
                                href={
                                  ticket.convertedTask.githubIssueUrl || '#'
                                }
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                              >
                                <GitBranch className="w-3 h-3" />#
                                {ticket.convertedTask.githubIssueNumber}
                              </a>
                            )}
                          </div>
                        ) : !['REJECTED', 'CLOSED'].includes(ticket.status) ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              disabled={convertingId === ticket.id}
                              onClick={() => handlePromote(ticket, false)}
                            >
                              <ArrowUpRight className="w-3.5 h-3.5 text-primary" />
                              <span>
                                {convertingId === ticket.id
                                  ? 'Promoting...'
                                  : 'Promote to Task'}
                              </span>
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="xs"
                              disabled={convertingId === ticket.id}
                              onClick={() => handlePromote(ticket, true)}
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              <span>
                                {convertingId === ticket.id
                                  ? 'Promoting...'
                                  : 'Promote + Push GitHub'}
                              </span>
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {/* Attachments + Separated Department & Internal Engineering Communication */}
                    <div className="pt-3 border-t border-border-subtle space-y-3">
                      {ticket.attachments && ticket.attachments.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-text-secondary inline-flex items-center gap-1">
                            <ImageIcon className="w-3.5 h-3.5 text-primary" />
                            Attachments:
                          </span>
                          {ticket.attachments.map((att, idx) => (
                            <a
                              key={idx}
                              href={att}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs px-2 py-0.5 rounded bg-surface-secondary border border-border text-primary hover:underline inline-flex items-center gap-1"
                            >
                              File #{idx + 1}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                        {/* Department-Visible Channel */}
                        <div className="p-3 rounded-lg bg-surface-secondary border border-border space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-text-primary flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5 text-primary" />
                              Department-Visible Updates
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setComposerTicketId(ticket.id);
                                setComposerVisibility('DEPARTMENT_VISIBLE');
                                setComposerMessage('');
                              }}
                              className="text-[11px] font-medium text-primary hover:underline"
                            >
                              + Post Update
                            </button>
                          </div>
                          {updates.filter(
                            (u) => u.visibility !== 'INTERNAL_ONLY'
                          ).length > 0 ? (
                            <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                              {updates
                                .filter((u) => u.visibility !== 'INTERNAL_ONLY')
                                .map((u) => (
                                  <div
                                    key={u.id}
                                    className="px-2.5 py-1.5 rounded bg-surface border border-border-subtle flex items-start justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-medium text-text-primary">
                                        {u.authorName}:{' '}
                                      </span>
                                      <span className="text-text-secondary">
                                        {u.message}
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-mono text-text-muted shrink-0">
                                      {format(new Date(u.createdAt), 'MMM d')}
                                    </span>
                                  </div>
                                ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-text-muted">
                              {ticket.devNotes ||
                                'No department-facing update posted yet.'}
                            </p>
                          )}
                        </div>

                        {/* Strictly Separated Internal Engineering Notes */}
                        <div className="p-3 rounded-lg bg-warning-soft/30 border border-warning/25 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-text-primary flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-warning" />
                              Internal Engineering Notes (Hidden from Portal)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setComposerTicketId(ticket.id);
                                setComposerVisibility('INTERNAL_ONLY');
                                setComposerMessage('');
                              }}
                              className="text-[11px] font-medium text-warning hover:underline"
                            >
                              + Add Internal Note
                            </button>
                          </div>
                          {updates.filter(
                            (u) => u.visibility === 'INTERNAL_ONLY'
                          ).length > 0 ? (
                            <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                              {updates
                                .filter((u) => u.visibility === 'INTERNAL_ONLY')
                                .map((u) => (
                                  <div
                                    key={u.id}
                                    className="px-2.5 py-1.5 rounded bg-surface border border-warning/25 flex items-start justify-between gap-2"
                                  >
                                    <div>
                                      <span className="font-medium text-text-primary">
                                        {u.authorName}:{' '}
                                      </span>
                                      <span className="text-text-secondary">
                                        {u.message}
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-mono text-text-muted shrink-0">
                                      {format(new Date(u.createdAt), 'MMM d')}
                                    </span>
                                  </div>
                                ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-text-secondary">
                              {ticket.internalNotes ||
                                'No internal engineering diagnostics recorded.'}
                            </p>
                          )}
                        </div>
                      </div>

                      {composerTicketId === ticket.id && (
                        <div className="p-3 rounded-lg bg-surface-secondary border border-primary/30 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-text-primary">
                              {composerVisibility === 'INTERNAL_ONLY'
                                ? 'Add Internal Engineering Note (Private to DevFlow Engineering)'
                                : 'Post Department-Visible Update (Visible in /portal)'}
                            </span>
                            <div className="inline-flex items-center gap-1.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() =>
                                  setComposerVisibility('DEPARTMENT_VISIBLE')
                                }
                                className={`px-2 py-0.5 rounded border ${
                                  composerVisibility === 'DEPARTMENT_VISIBLE'
                                    ? 'bg-primary-soft border-primary/30 text-primary font-medium'
                                    : 'border-border text-text-secondary'
                                }`}
                              >
                                Department-Visible
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setComposerVisibility('INTERNAL_ONLY')
                                }
                                className={`px-2 py-0.5 rounded border ${
                                  composerVisibility === 'INTERNAL_ONLY'
                                    ? 'bg-warning-soft border-warning/30 text-warning font-medium'
                                    : 'border-border text-text-secondary'
                                }`}
                              >
                                Internal Only
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor={`note-composer-${ticket.id}`}
                              className="sr-only"
                            >
                              Update message
                            </label>
                            <Input
                              id={`note-composer-${ticket.id}`}
                              inputSize="sm"
                              value={composerMessage}
                              onChange={(e) =>
                                setComposerMessage(e.target.value)
                              }
                              placeholder={
                                composerVisibility === 'INTERNAL_ONLY'
                                  ? 'Internal stack trace, PAT context, or technical notes...'
                                  : 'Status update visible to requesting department...'
                              }
                            />
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={postingUpdate || !composerMessage.trim()}
                              onClick={() => handlePostNote(ticket.id)}
                            >
                              <Send className="w-3 h-3" />
                              <span>{postingUpdate ? 'Saving' : 'Post'}</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setComposerTicketId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. REQUEST HISTORY ARCHIVE TAB */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-lg bg-surface border border-border p-0.5">
              <button
                type="button"
                aria-pressed={historyFilter === 'ARCHIVE'}
                onClick={() => setHistoryFilter('ARCHIVE')}
                className={`px-3 h-7 rounded-md text-xs font-medium transition-colors ${
                  historyFilter === 'ARCHIVE'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Resolved, Rejected &amp; Closed
              </button>
              <button
                type="button"
                aria-pressed={historyFilter === 'ALL'}
                onClick={() => setHistoryFilter('ALL')}
                className={`px-3 h-7 rounded-md text-xs font-medium transition-colors ${
                  historyFilter === 'ALL'
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                All Recorded Requests ({tickets.length})
              </button>
            </div>
            <span className="text-xs text-text-secondary">
              {sortedHistoryTickets.length} records
            </span>
          </div>

          {sortedHistoryTickets.length === 0 ? (
            <EmptyState
              title="No archived requests yet"
              description="Resolved, rejected, and closed department requests will appear here."
            />
          ) : (
            <Card className="overflow-hidden">
              <div
                tabIndex={0}
                role="region"
                aria-label="Department Request History"
                className="overflow-x-auto"
              >
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <caption className="sr-only">
                    Department Request History Archive
                  </caption>
                  <thead>
                    <tr className="border-b border-border bg-surface-secondary text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      <th
                        scope="col"
                        aria-sort={
                          historySortKey === 'ticketNumber'
                            ? historySortDir
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => toggleHistorySort('ticketNumber')}
                          className="w-full py-2.5 px-4 text-left inline-flex items-center gap-1 hover:text-text-primary"
                        >
                          <span>Req #</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          historySortKey === 'title'
                            ? historySortDir
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => toggleHistorySort('title')}
                          className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary"
                        >
                          <span>Request Summary</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          historySortKey === 'department'
                            ? historySortDir
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => toggleHistorySort('department')}
                          className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary"
                        >
                          <span>Department</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          historySortKey === 'status'
                            ? historySortDir
                            : undefined
                        }
                        className="p-0"
                      >
                        <button
                          type="button"
                          onClick={() => toggleHistorySort('status')}
                          className="w-full py-2.5 px-3 text-left inline-flex items-center gap-1 hover:text-text-primary"
                        >
                          <span>Outcome</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th scope="col" className="py-2.5 px-3">
                        Linked Task / Explanation
                      </th>
                      <th
                        scope="col"
                        aria-sort={
                          historySortKey === 'updatedAt'
                            ? historySortDir
                            : undefined
                        }
                        className="p-0 text-right"
                      >
                        <button
                          type="button"
                          onClick={() => toggleHistorySort('updatedAt')}
                          className="w-full py-2.5 px-4 text-right inline-flex items-center justify-end gap-1 hover:text-text-primary"
                        >
                          <span>Updated</span>
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-xs">
                    {sortedHistoryTickets.map((tk) => {
                      const taskObj = tk.convertedTaskId
                        ? tasks.find((t) => t.id === tk.convertedTaskId) || null
                        : null;
                      return (
                        <tr
                          key={tk.id}
                          className="hover:bg-surface-hover transition-colors"
                        >
                          <td className="py-2.5 px-4 font-mono text-primary font-medium">
                            #{tk.ticketNumber}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-text-primary">
                              {tk.title}
                            </div>
                            <div className="text-[11px] text-text-muted">
                              {tk.project?.name}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-text-secondary">
                            {tk.client?.company || tk.client?.name}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusBadge status={tk.status} size="xs" />
                          </td>
                          <td className="py-2.5 px-3 max-w-xs">
                            {taskObj ? (
                              <button
                                type="button"
                                onClick={() => onSelectTask(taskObj)}
                                className="text-primary hover:underline font-medium text-left"
                              >
                                {taskObj.title}
                              </button>
                            ) : tk.decisionReason ? (
                              <span className="text-text-secondary line-clamp-2">
                                {tk.decisionReason}
                              </span>
                            ) : (
                              <span className="text-text-muted">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-text-secondary">
                            {format(new Date(tk.updatedAt), 'MMM d, yyyy')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Add / Edit Department Portal Modal */}
      <Modal
        open={showDeptModal}
        onClose={() => setShowDeptModal(false)}
        title={
          editingDept
            ? `Edit Department · ${editingDept.company || editingDept.name}`
            : 'Register Department for LAN Portal'
        }
        subtitle="Generates or updates a dedicated department portal access key for internal LAN intake"
      >
        <form onSubmit={handleSaveDept} className="space-y-4">
          {deptError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger"
            >
              {deptError}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dept-form-name"
              className="text-xs font-medium text-text-primary"
            >
              Department Contact Lead <span aria-hidden="true">*</span>
            </label>
            <Input
              id="dept-form-name"
              required
              autoFocus
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g., Sarah Chen"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dept-form-company"
              className="text-xs font-medium text-text-primary"
            >
              Department / Division Name
            </label>
            <Input
              id="dept-form-company"
              value={deptCompany}
              onChange={(e) => setDeptCompany(e.target.value)}
              placeholder="e.g., Finance & Operations"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dept-form-email"
              className="text-xs font-medium text-text-primary"
            >
              Department Contact Email
            </label>
            <Input
              id="dept-form-email"
              type="email"
              value={deptEmail}
              onChange={(e) => setDeptEmail(e.target.value)}
              placeholder="ops-requests@company.local"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dept-form-key"
              className="text-xs font-medium text-text-primary"
            >
              Portal Access Key (auto-generated if blank)
            </label>
            <Input
              id="dept-form-key"
              value={deptKey}
              onChange={(e) => setDeptKey(e.target.value)}
              placeholder="e.g., finance-lan-portal"
              className="font-mono"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowDeptModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={savingDept}
            >
              {savingDept
                ? 'Saving...'
                : editingDept
                ? 'Save Department'
                : 'Create Department Portal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reject / Clarification Explanation Modal */}
      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={
          decisionModal?.mode === 'REJECT'
            ? `Decline Request #${decisionModal.ticket.ticketNumber}`
            : `Request Clarification · #${decisionModal?.ticket.ticketNumber}`
        }
        subtitle={
          decisionModal?.mode === 'REJECT'
            ? 'Provide a clear explanation visible to the submitting department.'
            : 'Ask the submitting department for steps, environment info, or expected behavior.'
        }
      >
        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="triage-decision-reason"
              className="text-xs font-medium text-text-primary"
            >
              {decisionModal?.mode === 'REJECT'
                ? 'Rejection Explanation'
                : 'Clarification Question'}{' '}
              <span aria-hidden="true">*</span>
            </label>
            <Textarea
              id="triage-decision-reason"
              rows={3}
              required
              autoFocus
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              placeholder={
                decisionModal?.mode === 'REJECT'
                  ? 'Explain why this request is out of scope, duplicate, or deferred...'
                  : 'Specify what logs, screenshots, or steps engineering needs...'
              }
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setDecisionModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                decisionModal?.mode === 'REJECT' ? 'danger' : 'primary'
              }
              size="sm"
              disabled={submittingDecision || !decisionReason.trim()}
            >
              {submittingDecision
                ? 'Saving...'
                : decisionModal?.mode === 'REJECT'
                ? 'Confirm Decline'
                : 'Send Clarification Request'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Department */}
      <ConfirmDialog
        open={Boolean(deleteDeptTarget)}
        onClose={() => setDeleteDeptTarget(null)}
        onConfirm={handleDeleteDept}
        destructive
        title={`Remove department "${deleteDeptTarget?.company || deleteDeptTarget?.name}"?`}
        description="Deleting this department also removes all department requests owned by it. Any promoted engineering tasks remain intact in their project."
        confirmLabel="Remove Department"
      />
    </div>
  );
}
