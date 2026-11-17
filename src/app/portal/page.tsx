'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ClientDTO,
  ClientTicketDTO,
  ProjectDTO,
  Severity,
  TicketType,
  TicketVisibility,
} from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, SearchInput, Select, Textarea } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/status-badge';
import { PriorityIndicator } from '@/components/ui/priority-indicator';
import { EmptyState, LoadingState } from '@/components/ui/feedback';
import {
  ShieldCheck,
  Send,
  Upload,
  CheckCircle2,
  Bug,
  Sparkles,
  FileEdit,
  HelpCircle,
  ArrowLeft,
  ExternalLink,
  Lock,
  Globe,
  MessageSquare,
  GitBranch,
  AlertCircle,
  X,
  Info,
} from 'lucide-react';
import { format } from 'date-fns';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.pdf',
  '.txt',
  '.log',
  '.csv',
  '.json',
]);

const STATUS_EXPLANATION: Record<string, string> = {
  OPEN: 'Queued for initial engineering review.',
  IN_REVIEW: 'Accepted by engineering and queued for planning.',
  NEEDS_INFO: 'Engineering requested clarification — please review and reply below.',
  IN_PROGRESS: 'Active engineering work is underway on the development board.',
  READY_FOR_QA: 'Fix or feature is ready for your department to verify.',
  RESOLVED: 'Completed and delivered by engineering.',
  REJECTED: 'Declined by engineering — see the explanation below.',
  CLOSED: 'Closed and archived.',
};

function DepartmentPortalContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialKey = searchParams.get('key') || 'apex-lan-portal-2026';

  const [accessKey, setAccessKey] = useState(initialKey);
  const [manualKeyInput, setManualKeyInput] = useState(initialKey);
  const [allClients, setAllClients] = useState<ClientDTO[]>([]);
  const [activeClient, setActiveClient] = useState<ClientDTO | null>(null);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [tickets, setTickets] = useState<ClientTicketDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [portalError, setPortalError] = useState<string | null>(null);

  // Submission Form State
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<TicketType>('BUG');
  const [severity, setSeverity] = useState<Severity>('NORMAL');
  const [visibility, setVisibility] = useState<TicketVisibility>('DEPARTMENT');
  const [attachments, setAttachments] = useState<
    { url: string; name: string }[]
  >([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // After-interaction field validation state
  const [touchedTitle, setTouchedTitle] = useState(false);
  const [touchedDesc, setTouchedDesc] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const descInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Tracking & Reply State
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'DEPARTMENT' | 'SHARED'>('ALL');
  const [trackSearch, setTrackSearch] = useState('');
  const [replyTicketId, setReplyTicketId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [postingReply, setPostingReply] = useState(false);

  useEffect(() => {
    const paramKey = searchParams.get('key');
    if (paramKey && paramKey !== accessKey) {
      setAccessKey(paramKey);
      setManualKeyInput(paramKey);
    }
  }, [searchParams, accessKey]);

  const loadPortalData = useCallback(async (keyToLoad: string) => {
    setLoading(true);
    setPortalError(null);
    try {
      const [clientsRes, projRes, portalRes] = await Promise.all([
        fetch('/api/clients'),
        fetch('/api/projects'),
        fetch(`/api/portal/tickets?accessKey=${encodeURIComponent(keyToLoad)}`),
      ]);

      const clientsData = await clientsRes.json();
      const projData = await projRes.json();
      const portalData = await portalRes.json();

      if (clientsData.clients) setAllClients(clientsData.clients);
      if (projData.projects) setProjects(projData.projects);

      if (!portalRes.ok || !portalData.client) {
        setActiveClient(null);
        setTickets([]);
        setPortalError(
          portalData.error || 'No department portal matched this access key.'
        );
        return;
      }

      setActiveClient(portalData.client);
      setTickets(portalData.tickets || []);
      const clientProjs = (projData.projects || []).filter(
        (p: ProjectDTO) => p.clientId === portalData.client.id
      );
      if (clientProjs.length > 0) {
        setProjectId(clientProjs[0].id);
      } else if (projData.projects?.[0]) {
        setProjectId(projData.projects[0].id);
      }
    } catch (err: unknown) {
      setPortalError(
        err instanceof Error ? err.message : 'Unable to load portal data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortalData(accessKey);
  }, [accessKey, loadPortalData]);

  const switchDepartmentKey = (nextKey: string) => {
    const trimmed = nextKey.trim();
    if (!trimmed) return;
    setAccessKey(trimmed);
    setManualKeyInput(trimmed);
    router.replace(`/portal?key=${encodeURIComponent(trimmed)}`, {
      scroll: false,
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('File exceeds the 5 MB upload limit.');
      return;
    }

    const dotIdx = file.name.lastIndexOf('.');
    const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
    if (!ALLOWED_EXTS.has(ext)) {
      setUploadError(
        'Unsupported file type. Allowed: PNG, JPG, WEBP, GIF, PDF, TXT, LOG, CSV, JSON.'
      );
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/uploads', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setUploadError(data.error || 'File upload failed.');
        return;
      }
      setAttachments((prev) => [
        ...prev,
        { url: data.url, name: data.name || file.name },
      ]);
    } catch {
      setUploadError('Network error while uploading attachment.');
    } finally {
      setUploading(false);
    }
  };

  const titleInvalid =
    (touchedTitle || submittedOnce) && title.trim().length < 3;
  const descInvalid =
    (touchedDesc || submittedOnce) && description.trim().length < 5;

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedOnce(true);
    setSubmitBanner(null);
    setSubmitError(null);

    if (title.trim().length < 3) {
      titleInputRef.current?.focus();
      return;
    }
    if (description.trim().length < 5) {
      descInputRef.current?.focus();
      return;
    }
    if (!projectId) {
      setSubmitError('Please choose a target project.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/portal/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessKey,
          projectId,
          title: title.trim(),
          description: description.trim(),
          type,
          severity,
          visibility,
          attachments: attachments.map((a) => a.url),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ticket) {
        setSubmitError(data.error || 'Failed to submit department request.');
        return;
      }
      setTickets((prev) => [data.ticket, ...prev]);
      setTitle('');
      setDescription('');
      setAttachments([]);
      setVisibility('DEPARTMENT');
      setTouchedTitle(false);
      setTouchedDesc(false);
      setSubmittedOnce(false);
      setSubmitBanner(
        `Request #${data.ticket.ticketNumber} submitted to the engineering triage queue.`
      );
    } catch {
      setSubmitError('Network error while submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostReply = async (ticketId: string) => {
    if (!replyDraft.trim()) return;
    setPostingReply(true);
    try {
      const res = await fetch('/api/portal/tickets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ticketId,
          action: 'ADD_UPDATE',
          accessKey,
          message: replyDraft.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.ticket) {
        setTickets((prev) =>
          prev.map((tk) => (tk.id === ticketId ? data.ticket : tk))
        );
        setReplyDraft('');
        setReplyTicketId(null);
      }
    } finally {
      setPostingReply(false);
    }
  };

  const deptProjects = projects.filter(
    (p) => !activeClient || p.clientId === activeClient.id
  );
  const selectableProjects = deptProjects.length > 0 ? deptProjects : projects;

  const filteredTickets = useMemo(() => {
    const q = trackSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (scopeFilter === 'DEPARTMENT' && activeClient) {
        if (t.clientId !== activeClient.id) return false;
      }
      if (scopeFilter === 'SHARED' && t.visibility !== 'SHARED') {
        return false;
      }
      if (q) {
        const hit =
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.project?.name || '').toLowerCase().includes(q) ||
          String(t.ticketNumber).includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [tickets, scopeFilter, activeClient, trackSearch]);

  const deptCount = activeClient
    ? tickets.filter((t) => t.clientId === activeClient.id).length
    : 0;
  const sharedCount = tickets.filter((t) => t.visibility === 'SHARED').length;

  return (
    <div className="min-h-screen bg-app text-text-primary selection:bg-primary-soft">
      {/* Top Bar */}
      <header className="border-b border-border bg-surface sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-xs shrink-0">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-text-primary tracking-tight">
                  DevFlow Department Request Portal
                </h1>
                <Badge variant="primary-light" size="xs">
                  Internal LAN Intake
                </Badge>
              </div>
              <p className="text-[11px] text-text-secondary">
                Internal company department submissions · Track engineering
                progress live
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="portal-dept-switch"
                className="text-xs text-text-secondary"
              >
                Department Portal:
              </label>
              <Select
                id="portal-dept-switch"
                selectSize="sm"
                value={
                  allClients.some((c) => c.accessKey === accessKey)
                    ? accessKey
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) switchDepartmentKey(e.target.value);
                }}
                className="w-auto max-w-[240px]"
              >
                {allClients.map((cl) => (
                  <option key={cl.id} value={cl.accessKey}>
                    {cl.company || cl.name} ({cl.accessKey})
                  </option>
                ))}
              </Select>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                switchDepartmentKey(manualKeyInput);
              }}
              className="hidden sm:flex items-center gap-1"
            >
              <label htmlFor="portal-manual-key" className="sr-only">
                Department access key
              </label>
              <Input
                id="portal-manual-key"
                inputSize="sm"
                value={manualKeyInput}
                onChange={(e) => setManualKeyInput(e.target.value)}
                placeholder="Enter key..."
                className="w-36 font-mono"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
              <Button type="submit" variant="secondary" size="sm">
                Load
              </Button>
            </form>

            <Link href="/clients?tab=requests">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Engineering Hub</span>
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Shared LAN Portal & Privacy Model Disclosure */}
        <div className="px-3.5 py-2.5 rounded-lg bg-surface border border-border flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
          <div className="flex items-start sm:items-center gap-2">
            <Info className="w-4 h-4 text-info shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong className="font-medium text-text-primary">
                Shared LAN Department Intake
              </strong>{' '}
              — Restricted requests stay scoped to the active department portal
              key; Shared Workspace requests appear across participating
              departments. Internal engineering notes remain hidden from portal
              responses.
            </span>
          </div>
          {activeClient && (
            <span className="font-mono text-[11px] text-primary shrink-0">
              Key: {activeClient.accessKey}
            </span>
          )}
        </div>

        {portalError && (
          <Card className="p-5 border-danger/30 bg-danger-soft/40">
            <div className="flex items-center gap-2 text-sm font-medium text-danger">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{portalError}</span>
            </div>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Request Submission Form */}
          <section className="lg:col-span-5">
            <Card className="p-5 space-y-4">
              <div>
                <Badge variant="primary-light" size="xs">
                  {activeClient?.company ||
                    activeClient?.name ||
                    'Department Request Portal'}
                </Badge>
                <h2
                  id="dept-submit-heading"
                  className="text-base font-semibold text-text-primary tracking-tight mt-2"
                >
                  Submit Department Request or Bug Report
                </h2>
                <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                  Fields marked with <span aria-hidden="true">*</span> are
                  required. Submissions route straight to engineering triage.
                </p>
              </div>

              {submitBanner && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3 rounded-lg bg-success-soft border border-success/30 text-success text-xs font-medium flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{submitBanner}</span>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-danger-soft border border-danger/30 text-danger text-xs font-medium flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <form
                aria-labelledby="dept-submit-heading"
                onSubmit={handleSubmitTicket}
                noValidate
                className="space-y-4"
              >
                {/* Target Project */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ticket-project"
                    className="text-xs font-medium text-text-primary"
                  >
                    Target Project / System <span aria-hidden="true">*</span>
                  </label>
                  <Select
                    id="ticket-project"
                    name="projectId"
                    required
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                  >
                    {selectableProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </div>

                {/* Category Radio Group */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-text-primary">
                    Category <span aria-hidden="true">*</span>
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'BUG', label: 'Bug Report', icon: Bug },
                      {
                        id: 'FEATURE_REQUEST',
                        label: 'New Feature',
                        icon: Sparkles,
                      },
                      {
                        id: 'CHANGE_REQUEST',
                        label: 'Change Request',
                        icon: FileEdit,
                      },
                      {
                        id: 'GENERAL_INQUIRY',
                        label: 'Inquiry',
                        icon: HelpCircle,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      const radioId = `req-type-${item.id}`;
                      const checked = type === item.id;
                      return (
                        <label
                          key={item.id}
                          htmlFor={radioId}
                          className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                            checked
                              ? 'bg-primary-soft border-primary/40 text-primary'
                              : 'bg-surface-secondary border-border text-text-secondary hover:text-text-primary'
                          }`}
                        >
                          <input
                            id={radioId}
                            type="radio"
                            name="type"
                            value={item.id}
                            checked={checked}
                            onChange={() => setType(item.id as TicketType)}
                            className="accent-primary"
                          />
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Priority / Severity */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-text-primary">
                    Priority / Severity <span aria-hidden="true">*</span>
                  </legend>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['LOW', 'NORMAL', 'HIGH', 'BLOCKER'] as Severity[]).map(
                      (sev) => {
                        const sevId = `sev-radio-${sev}`;
                        const checked = severity === sev;
                        return (
                          <label
                            key={sev}
                            htmlFor={sevId}
                            className={`flex items-center justify-center p-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-primary-soft border-primary/40 text-primary'
                                : 'bg-surface-secondary border-border text-text-secondary hover:text-text-primary'
                            }`}
                          >
                            <input
                              id={sevId}
                              type="radio"
                              name="severity"
                              value={sev}
                              checked={checked}
                              onChange={() => setSeverity(sev)}
                              className="sr-only"
                            />
                            <span>{sev}</span>
                          </label>
                        );
                      }
                    )}
                  </div>
                </fieldset>

                {/* Visibility Scope */}
                <fieldset className="space-y-2">
                  <legend className="text-xs font-medium text-text-primary">
                    Request Visibility <span aria-hidden="true">*</span>
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      htmlFor="vis-dept"
                      className={`p-2.5 rounded-lg border cursor-pointer transition-colors flex items-start gap-2 ${
                        visibility === 'DEPARTMENT'
                          ? 'bg-primary-soft border-primary/40 text-text-primary'
                          : 'bg-surface-secondary border-border text-text-secondary'
                      }`}
                    >
                      <input
                        id="vis-dept"
                        type="radio"
                        name="visibility"
                        value="DEPARTMENT"
                        checked={visibility === 'DEPARTMENT'}
                        onChange={() => setVisibility('DEPARTMENT')}
                        className="mt-0.5 accent-primary"
                      />
                      <div className="text-xs">
                        <span className="font-semibold flex items-center gap-1 text-text-primary">
                          <Lock className="w-3 h-3 text-primary" />
                          Department Only
                        </span>
                        <span className="text-[11px] text-text-secondary block mt-0.5">
                          Visible to your department &amp; engineering triage.
                        </span>
                      </div>
                    </label>

                    <label
                      htmlFor="vis-shared"
                      className={`p-2.5 rounded-lg border cursor-pointer transition-colors flex items-start gap-2 ${
                        visibility === 'SHARED'
                          ? 'bg-primary-soft border-primary/40 text-text-primary'
                          : 'bg-surface-secondary border-border text-text-secondary'
                      }`}
                    >
                      <input
                        id="vis-shared"
                        type="radio"
                        name="visibility"
                        value="SHARED"
                        checked={visibility === 'SHARED'}
                        onChange={() => setVisibility('SHARED')}
                        className="mt-0.5 accent-primary"
                      />
                      <div className="text-xs">
                        <span className="font-semibold flex items-center gap-1 text-text-primary">
                          <Globe className="w-3 h-3 text-info" />
                          Shared Workspace
                        </span>
                        <span className="text-[11px] text-text-secondary block mt-0.5">
                          Discoverable across other LAN departments.
                        </span>
                      </div>
                    </label>
                  </div>
                </fieldset>

                {/* Summary / Title */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ticket-title"
                    className="text-xs font-medium text-text-primary"
                  >
                    Summary / Title <span aria-hidden="true">*</span>
                  </label>
                  <Input
                    ref={titleInputRef}
                    id="ticket-title"
                    name="title"
                    type="text"
                    required
                    minLength={3}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onBlur={() => setTouchedTitle(true)}
                    aria-invalid={titleInvalid}
                    aria-describedby={
                      titleInvalid ? 'ticket-title-error' : undefined
                    }
                    placeholder="Concise summary of the bug or request..."
                  />
                  {titleInvalid && (
                    <span
                      id="ticket-title-error"
                      className="text-[11px] text-danger flex items-center gap-1"
                    >
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      Please enter at least 3 characters for the summary.
                    </span>
                  )}
                </div>

                {/* Details */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="ticket-desc"
                    className="text-xs font-medium text-text-primary"
                  >
                    Details, Reproduction Steps &amp; Expected Outcome{' '}
                    <span aria-hidden="true">*</span>
                  </label>
                  <Textarea
                    ref={descInputRef}
                    id="ticket-desc"
                    name="description"
                    rows={4}
                    required
                    minLength={5}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    onBlur={() => setTouchedDesc(true)}
                    aria-invalid={descInvalid}
                    aria-describedby={
                      descInvalid ? 'ticket-desc-error' : 'ticket-desc-hint'
                    }
                    placeholder="Describe what occurred, steps to reproduce, expected behavior, or business impact..."
                  />
                  <span id="ticket-desc-hint" className="text-[11px] text-text-muted">
                    Include exact screen names, order IDs, or expected behavior
                    when reporting bugs.
                  </span>
                  {descInvalid && (
                    <span
                      id="ticket-desc-error"
                      className="text-[11px] text-danger flex items-center gap-1"
                    >
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      Please provide a clear description (at least 5 characters).
                    </span>
                  )}
                </div>

                {/* Attachment Upload */}
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="ticket-attachment"
                    className="text-xs font-medium text-text-primary flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5 text-primary" />
                    Attachments (Max 5 MB · PNG, JPG, WEBP, GIF, PDF, TXT, LOG, CSV, JSON)
                  </label>
                  <input
                    id="ticket-attachment"
                    name="attachment"
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.log,.csv,.json"
                    onChange={handleFileUpload}
                    className="text-xs text-text-secondary file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-border file:text-xs file:font-medium file:bg-surface-secondary file:text-text-primary hover:file:bg-surface-hover cursor-pointer"
                  />
                  {uploading && (
                    <span className="text-xs text-primary">
                      Uploading file to local LAN server...
                    </span>
                  )}
                  {uploadError && (
                    <span
                      role="alert"
                      className="text-xs text-danger flex items-center gap-1"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {uploadError}
                    </span>
                  )}
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {attachments.map((att, i) => (
                        <span
                          key={att.url}
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-success-soft text-success border border-success/25"
                        >
                          <span>{att.name}</span>
                          <button
                            type="button"
                            aria-label={`Remove attachment ${att.name}`}
                            onClick={() =>
                              setAttachments((prev) =>
                                prev.filter((_, idx) => idx !== i)
                              )
                            }
                            className="hover:text-danger"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={submitting || !activeClient}
                  className="w-full"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Submitting Request...'
                      : 'Submit Request to Engineering'}
                  </span>
                </Button>
              </form>
            </Card>
          </section>

          {/* Right Column: Live Department Request Tracker */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-text-primary tracking-tight">
                  Submitted Requests &amp; Engineering Progress
                </h2>
                <p className="text-xs text-text-secondary">
                  Viewing accessible requests for{' '}
                  <strong className="text-text-primary">
                    {activeClient?.company || activeClient?.name || 'Portal'}
                  </strong>
                </p>
              </div>
              <Badge variant="outline" size="sm">
                {filteredTickets.length} shown
              </Badge>
            </div>

            {/* Filter Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-surface border border-border">
              <div
                role="group"
                aria-label="Request visibility filter"
                className="inline-flex items-center rounded-md bg-surface-secondary border border-border p-0.5"
              >
                {[
                  { id: 'ALL', label: `All (${tickets.length})` },
                  { id: 'DEPARTMENT', label: `My Dept (${deptCount})` },
                  { id: 'SHARED', label: `Shared (${sharedCount})` },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={scopeFilter === opt.id}
                    onClick={() =>
                      setScopeFilter(opt.id as 'ALL' | 'DEPARTMENT' | 'SHARED')
                    }
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                      scopeFilter === opt.id
                        ? 'bg-surface text-text-primary shadow-xs'
                        : 'text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <SearchInput
                value={trackSearch}
                onChange={(e) => setTrackSearch(e.target.value)}
                onClear={() => setTrackSearch('')}
                placeholder="Search #req, title, project..."
                className="w-full sm:w-56"
              />
            </div>

            {loading ? (
              <LoadingState label="Loading department requests..." />
            ) : filteredTickets.length === 0 ? (
              <EmptyState
                title="No requests in this view"
                description="Use the form on the left to submit a request or switch visibility filter."
              />
            ) : (
              <div className="space-y-3.5">
                {filteredTickets.map((t) => {
                  const isOwnDept =
                    activeClient && t.clientId === activeClient.id;
                  const deptVisibleUpdates = (t.updates || []).filter(
                    (u) => u.visibility !== 'INTERNAL_ONLY'
                  );

                  return (
                    <Card key={t.id} className="p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-surface-secondary border border-border text-primary">
                            Req #{t.ticketNumber}
                          </span>
                          <PriorityIndicator priority={t.severity} compact />
                          <Badge variant="outline" size="xs">
                            {t.type.replace(/_/g, ' ')}
                          </Badge>
                          <Badge
                            variant={
                              t.visibility === 'SHARED'
                                ? 'info-light'
                                : 'secondary'
                            }
                            size="xs"
                          >
                            {t.visibility === 'SHARED' ? (
                              <>
                                <Globe className="w-2.5 h-2.5" />
                                Shared
                              </>
                            ) : (
                              <>
                                <Lock className="w-2.5 h-2.5" />
                                Dept Only
                              </>
                            )}
                          </Badge>
                          {!isOwnDept && t.client && (
                            <span className="text-[11px] text-text-muted">
                              From {t.client.company || t.client.name}
                            </span>
                          )}
                        </div>

                        <StatusBadge status={t.status} size="sm" />
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-text-primary">
                          {t.title}
                        </h3>
                        <p className="text-xs text-text-secondary mt-1 leading-relaxed whitespace-pre-line">
                          {t.description}
                        </p>
                      </div>

                      {/* Clear Status Explanation */}
                      <div className="px-3 py-2 rounded-md bg-surface-secondary border border-border-subtle text-xs text-text-secondary flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong className="text-text-primary">
                            Status:
                          </strong>{' '}
                          {STATUS_EXPLANATION[t.status] ||
                            t.status.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[11px] text-text-muted">
                          {t.project?.name} ·{' '}
                          {format(new Date(t.createdAt), 'MMM d, yyyy h:mm a')}
                        </span>
                      </div>

                      {/* Decision / Rejection / Clarification Callout */}
                      {t.decisionReason && (
                        <div
                          className={`p-3 rounded-md border text-xs ${
                            t.status === 'REJECTED'
                              ? 'bg-danger-soft border-danger/25 text-danger'
                              : t.status === 'NEEDS_INFO'
                              ? 'bg-warning-soft border-warning/30 text-warning'
                              : 'bg-info-soft border-info/25 text-info'
                          }`}
                        >
                          <strong className="font-semibold">
                            {t.status === 'REJECTED'
                              ? 'Engineering Decision Explanation: '
                              : t.status === 'NEEDS_INFO'
                              ? 'Clarification Requested: '
                              : 'Engineering Note: '}
                          </strong>
                          <span className="text-text-primary">
                            {t.decisionReason}
                          </span>
                        </div>
                      )}

                      {/* Linked Engineering Task */}
                      {t.convertedTask && (
                        <div className="px-3 py-2 rounded-md bg-success-soft/70 border border-success/25 text-xs flex flex-wrap items-center justify-between gap-2">
                          <span className="text-text-primary">
                            <strong className="text-success">
                              Linked Engineering Work:
                            </strong>{' '}
                            {t.convertedTask.title}
                          </span>
                          <div className="flex items-center gap-2">
                            <StatusBadge
                              status={t.convertedTask.status}
                              size="xs"
                            />
                            {t.convertedTask.githubIssueNumber && (
                              <a
                                href={t.convertedTask.githubIssueUrl || '#'}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline"
                              >
                                <GitBranch className="w-3 h-3" />#
                                {t.convertedTask.githubIssueNumber}
                              </a>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Attachments */}
                      {t.attachments && t.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {t.attachments.map((att, idx) => (
                            <a
                              key={idx}
                              href={att}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-surface-secondary border border-border text-primary hover:underline"
                            >
                              Attachment #{idx + 1}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      )}

                      {/* Department-Visible Updates History */}
                      {(deptVisibleUpdates.length > 0 || t.devNotes) && (
                        <div className="pt-2 border-t border-border-subtle space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted flex items-center gap-1">
                            <MessageSquare className="w-3 h-3" />
                            Department-Visible Updates
                          </p>
                          {deptVisibleUpdates.length > 0 ? (
                            <div className="space-y-1.5">
                              {deptVisibleUpdates.map((upd) => (
                                <div
                                  key={upd.id}
                                  className="px-3 py-2 rounded-md bg-surface-secondary border border-border-subtle text-xs flex flex-wrap items-start justify-between gap-2"
                                >
                                  <div>
                                    <span className="font-medium text-text-primary">
                                      {upd.authorName}:{' '}
                                    </span>
                                    <span className="text-text-secondary">
                                      {upd.message}
                                    </span>
                                  </div>
                                  <span className="text-[10px] font-mono text-text-muted shrink-0">
                                    {format(
                                      new Date(upd.createdAt),
                                      'MMM d, h:mm a'
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            t.devNotes && (
                              <p className="text-xs text-text-secondary bg-surface-secondary border border-border-subtle px-3 py-2 rounded-md">
                                {t.devNotes}
                              </p>
                            )
                          )}
                        </div>
                      )}

                      {/* Department Reply Action */}
                      {!['REJECTED', 'CLOSED'].includes(t.status) && (
                        <div className="pt-1">
                          {replyTicketId === t.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor={`portal-reply-${t.id}`}
                                className="sr-only"
                              >
                                Reply to engineering
                              </label>
                              <Input
                                id={`portal-reply-${t.id}`}
                                inputSize="sm"
                                value={replyDraft}
                                onChange={(e) => setReplyDraft(e.target.value)}
                                placeholder="Add clarification details or reply to engineering..."
                                className="flex-1 min-w-[200px]"
                              />
                              <Button
                                type="button"
                                variant="primary"
                                size="xs"
                                disabled={postingReply || !replyDraft.trim()}
                                onClick={() => handlePostReply(t.id)}
                              >
                                {postingReply ? 'Sending...' : 'Send Reply'}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  setReplyTicketId(null);
                                  setReplyDraft('');
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTicketId(t.id);
                                setReplyDraft('');
                              }}
                              className="text-xs font-medium text-primary hover:underline"
                            >
                              {t.status === 'NEEDS_INFO'
                                ? 'Reply to Clarification Request →'
                                : '+ Add Update / Follow-up Note'}
                            </button>
                          )}
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default function DepartmentPortalPage() {
  return (
    <Suspense
      fallback={<LoadingState label="Loading Department Request Portal..." />}
    >
      <DepartmentPortalContent />
    </Suspense>
  );
}
