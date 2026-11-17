'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useWorkspace } from '@/context/WorkspaceContext';
import {
  ClientTriageView,
  DepartmentHubTab,
} from '@/components/ClientTriageView';
import { LoadingState, ErrorState } from '@/components/ui/feedback';

function ClientsContent() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab') || 'hub';
  const activeTab: DepartmentHubTab = (
    ['hub', 'portals', 'requests', 'history'].includes(rawTab) ? rawTab : 'hub'
  ) as DepartmentHubTab;

  const ticketParam = searchParams.get('ticket');
  const deptParam = searchParams.get('dept');

  const {
    tickets,
    clients,
    projects,
    tasks,
    loading,
    error,
    refreshAll,
    setSelectedTask,
    showToast,
  } = useWorkspace();

  if (loading) return <LoadingState label="Loading department workspace..." />;
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  const headingMap: Record<
    DepartmentHubTab,
    { title: string; subtitle: string }
  > = {
    hub: {
      title: 'Department Hub',
      subtitle:
        'Overview of internal company departments, request intake queues, and triage workflows. External clients communicate on WhatsApp outside this portal.',
    },
    portals: {
      title: 'Department Portals',
      subtitle:
        'Manage internal department LAN portals, contacts, associated systems, and portal access keys.',
    },
    requests: {
      title: 'Incoming Department Requests',
      subtitle:
        'Review incoming department requests, record clarifications or decisions, separate internal notes from portal updates, and promote accepted work to tasks.',
    },
    history: {
      title: 'Request History',
      subtitle:
        'Resolved, rejected, and archived internal department requests with recorded outcomes and linked engineering tasks.',
    },
  };

  const meta = headingMap[activeTab] || headingMap.hub;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-text-primary tracking-tight">
          {meta.title}
        </h1>
        <p className="text-[13px] text-text-secondary">{meta.subtitle}</p>
      </div>

      <ClientTriageView
        activeTab={activeTab}
        tickets={tickets}
        clients={clients}
        projects={projects}
        tasks={tasks}
        initialTicketId={ticketParam}
        initialDeptId={deptParam}
        onSelectTask={(t) => setSelectedTask(t)}
        onRefresh={refreshAll}
        onToast={showToast}
      />
    </div>
  );
}

export default function ClientsPage() {
  return (
    <Suspense
      fallback={<LoadingState label="Loading departments module..." />}
    >
      <ClientsContent />
    </Suspense>
  );
}
