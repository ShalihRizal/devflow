'use client';

import React, { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { useWorkspace } from '@/context/WorkspaceContext';
import type { DepartmentHubTab } from '@/components/ClientTriageView';
import { LoadingState, ErrorState } from '@/components/ui/feedback';

const ClientTriageView = dynamic(
  () =>
    import('@/components/ClientTriageView').then((m) => m.ClientTriageView),
  {
    loading: () => <LoadingState label="Loading department triage workspace..." />,
  }
);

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

  const headingMap: Record<DepartmentHubTab, string> = {
    hub: 'Department Hub',
    portals: 'Department Portals',
    requests: 'Incoming Department Requests',
    history: 'Request History',
  };

  const title = headingMap[activeTab] || headingMap.hub;

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-semibold text-text-primary tracking-tight">
        {title}
      </h1>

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
