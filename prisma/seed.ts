import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding DevFlow database...');

  // Clear existing data in safe order
  await prisma.subtask.deleteMany({});
  await prisma.clientTicket.deleteMany({});
  await prisma.task.deleteMany({});
  await prisma.milestone.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.client.deleteMany({});
  await prisma.gitHubAccount.deleteMany({});

  const now = new Date();
  const addDays = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  // 1. Create Multiple GitHub Accounts
  const personalAccount = await prisma.gitHubAccount.create({
    data: {
      label: 'Personal Studio (@alex-dev)',
      username: 'alex-dev',
      token: 'ghp_demo_personal_token_89a7b6c5d4e3f2',
      avatarUrl: 'https://avatars.githubusercontent.com/u/9919?v=4',
      lastSyncAt: addDays(-1),
    },
  });

  const agencyAccount = await prisma.gitHubAccount.create({
    data: {
      label: 'Enterprise Org (@nexus-agency)',
      username: 'nexus-agency',
      token: 'ghp_demo_agency_org_token_1122334455',
      avatarUrl: 'https://avatars.githubusercontent.com/u/1342004?v=4',
      lastSyncAt: now,
    },
  });

  const clientOrgAccount = await prisma.gitHubAccount.create({
    data: {
      label: 'Client Dedicated (@fintech-global)',
      username: 'fintech-global',
      token: 'ghp_demo_fintech_client_token_99887766',
      avatarUrl: 'https://avatars.githubusercontent.com/u/6154722?v=4',
      lastSyncAt: now,
    },
  });

  // 2. Create Clients with unique LAN Portal Access Keys
  const clientApex = await prisma.client.create({
    data: {
      name: 'Sarah Jenkins',
      company: 'Apex Logistics ERP',
      email: 'sarah@apexlogistics.local',
      accessKey: 'apex-lan-portal-2026',
    },
  });

  const clientVanguard = await prisma.client.create({
    data: {
      name: 'Marcus Vance',
      company: 'Vanguard FinTech',
      email: 'mvance@vanguard-fin.local',
      accessKey: 'vanguard-lan-portal-2026',
    },
  });

  const clientNova = await prisma.client.create({
    data: {
      name: 'Elena Rostova',
      company: 'Nova MedTech',
      email: 'elena@novamed.local',
      accessKey: 'nova-lan-portal-2026',
    },
  });

  // 3. Create Projects linked to different GitHub Accounts & Clients
  const projErp = await prisma.project.create({
    data: {
      name: 'Apex Warehouse & Fleet ERP',
      description: 'Real-time barcode inventory, dispatch routing, and fleet telemetry suite.',
      color: '#6366f1',
      githubRepo: 'nexus-agency/apex-erp-core',
      githubAccountId: agencyAccount.id,
      clientId: clientApex.id,
      lastSyncedAt: now,
    },
  });

  const projPayment = await prisma.project.create({
    data: {
      name: 'Vanguard Settlement Engine',
      description: 'High-throughput ISO-20022 ledger reconciliation & instant payout gateway.',
      color: '#10b981',
      githubRepo: 'fintech-global/settlement-engine',
      githubAccountId: clientOrgAccount.id,
      clientId: clientVanguard.id,
      lastSyncedAt: now,
    },
  });

  const projMedPortal = await prisma.project.create({
    data: {
      name: 'Nova Patient Diagnostics Hub',
      description: 'DICOM imaging viewer and HL7 lab report portal for clinical staff.',
      color: '#f59e0b',
      githubRepo: 'alex-dev/nova-dicom-portal',
      githubAccountId: personalAccount.id,
      clientId: clientNova.id,
      lastSyncedAt: addDays(-1),
    },
  });

  // 4. Create Milestones for Timeline / Gantt View
  const msErpV2 = await prisma.milestone.create({
    data: {
      title: 'v2.4 Warehouse Scanner Release',
      description: 'Offline Zebra handheld sync & batch QR manifest generation',
      startDate: addDays(-7),
      dueDate: addDays(10),
      status: 'ACTIVE',
      projectId: projErp.id,
    },
  });

  const msPaymentAudit = await prisma.milestone.create({
    data: {
      title: 'Q4 Ledger Compliance & Stress Test',
      description: 'Zero-downtime settlement failover and multi-currency reconciliation',
      startDate: addDays(-3),
      dueDate: addDays(18),
      status: 'ACTIVE',
      projectId: projPayment.id,
    },
  });

  const msMedLaunch = await prisma.milestone.create({
    data: {
      title: 'Clinical Trial Pilot Rollout',
      description: 'Radiology sign-off workflow & encrypted local PACS cache',
      startDate: addDays(2),
      dueDate: addDays(25),
      status: 'ACTIVE',
      projectId: projMedPortal.id,
    },
  });

  // 5. Create Tasks across Kanban Columns with Subtasks
  const task1 = await prisma.task.create({
    data: {
      title: 'Fix race condition in concurrent pallet check-in webhook',
      description: 'When two handheld scanners submit the same manifest within 150ms, duplicate stock ledger entries are created. Implement row-level advisory lock.',
      status: 'IN_PROGRESS',
      priority: 'URGENT',
      type: 'BUG',
      order: 1000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['bug', 'database', 'concurrency']),
      githubIssueNumber: 142,
      githubIssueUrl: 'https://github.com/nexus-agency/apex-erp-core/issues/142',
      githubSyncStatus: 'SYNCED',
      projectId: projErp.id,
      milestoneId: msErpV2.id,
      startDate: addDays(-4),
      dueDate: addDays(2),
      subtasks: {
        create: [
          { title: 'Reproduce race condition with k6 load script', completed: true, order: 1 },
          { title: 'Add PostgreSQL pg_advisory_xact_lock on manifest_id', completed: true, order: 2 },
          { title: 'Write idempotency key regression test', completed: false, order: 3 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      title: 'Offline IndexedDB queue for warehouse dead-zones',
      description: 'Allow warehouse staff to scan up to 500 items while Wi-Fi drops in cold storage rooms, auto-syncing upon reconnection.',
      status: 'TODO',
      priority: 'HIGH',
      type: 'FEATURE',
      order: 1000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['enhancement', 'offline-first', 'pwa']),
      githubIssueNumber: 148,
      githubIssueUrl: 'https://github.com/nexus-agency/apex-erp-core/issues/148',
      githubSyncStatus: 'SYNCED',
      projectId: projErp.id,
      milestoneId: msErpV2.id,
      startDate: addDays(1),
      dueDate: addDays(8),
      subtasks: {
        create: [
          { title: 'Design IndexedDB schema for pending scans', completed: true, order: 1 },
          { title: 'Build conflict resolution UI banner', completed: false, order: 2 },
          { title: 'Test background sync retry backoff', completed: false, order: 3 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      title: 'ISO-20022 pacs.008 XML parser memory optimization',
      description: 'Switch from DOM parser to streaming SAX parser for batch files exceeding 250MB on the bare-metal worker nodes.',
      status: 'CODE_REVIEW',
      priority: 'HIGH',
      type: 'TASK',
      order: 1000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['performance', 'iso20022', 'rust-worker']),
      githubIssueNumber: 89,
      githubIssueUrl: 'https://github.com/fintech-global/settlement-engine/issues/89',
      githubPrUrl: 'https://github.com/fintech-global/settlement-engine/pull/94',
      githubSyncStatus: 'SYNCED',
      projectId: projPayment.id,
      milestoneId: msPaymentAudit.id,
      startDate: addDays(-5),
      dueDate: addDays(1),
      subtasks: {
        create: [
          { title: 'Implement streaming XML tokenizer', completed: true, order: 1 },
          { title: 'Benchmark heap allocation with 500k transactions', completed: true, order: 2 },
          { title: 'Sign-off from security audit', completed: true, order: 3 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      title: 'Multi-signature treasury approval workflow',
      description: 'Require 2-of-3 hardware key signatures for outbound wire batches over $50,000.',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      type: 'FEATURE',
      order: 2000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['security', 'webauthn', 'compliance']),
      githubIssueNumber: 92,
      githubIssueUrl: 'https://github.com/fintech-global/settlement-engine/issues/92',
      githubSyncStatus: 'SYNCED',
      projectId: projPayment.id,
      milestoneId: msPaymentAudit.id,
      startDate: addDays(-2),
      dueDate: addDays(12),
      subtasks: {
        create: [
          { title: 'WebAuthn FIDO2 challenge endpoint', completed: true, order: 1 },
          { title: 'Pending approval quorum state machine', completed: false, order: 2 },
          { title: 'Audit trail cryptographic hash chain', completed: false, order: 3 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      title: 'DICOM WebGL contrast & window-leveling GPU shader',
      description: 'Hardware-accelerated Hounsfield unit windowing for 16-bit CT scan slices in browser.',
      status: 'CLIENT_QA',
      priority: 'MEDIUM',
      type: 'FEATURE',
      order: 1000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['webgl', 'imaging', 'medical']),
      githubIssueNumber: 31,
      githubIssueUrl: 'https://github.com/alex-dev/nova-dicom-portal/issues/31',
      githubSyncStatus: 'SYNCED',
      projectId: projMedPortal.id,
      milestoneId: msMedLaunch.id,
      startDate: addDays(-6),
      dueDate: addDays(4),
      subtasks: {
        create: [
          { title: '16-bit grayscale texture upload pipeline', completed: true, order: 1 },
          { title: 'Crosshair synchronized multi-planar reconstruction', completed: true, order: 2 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      title: 'Automated nightly ZFS snapshot & PostgreSQL pg_dump verification',
      description: 'Configure Dell PowerEdge R750 local RAID-10 backup rotation with integrity checksum verification.',
      status: 'DONE',
      priority: 'MEDIUM',
      type: 'CHORE',
      order: 1000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['infra', 'poweredge', 'backup']),
      githubSyncStatus: 'LOCAL',
      projectId: projErp.id,
      milestoneId: msErpV2.id,
      startDate: addDays(-8),
      dueDate: addDays(-2),
      subtasks: {
        create: [
          { title: 'Write backup.sh with 30-day retention', completed: true, order: 1 },
          { title: 'Verify restore on staging container', completed: true, order: 2 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      title: 'Support thermal label printer ZPL-II templates for fragile cargo',
      description: 'Add custom 4x6 inch ZPL template with hazard icons and customs HS codes.',
      status: 'BACKLOG',
      priority: 'LOW',
      type: 'FEATURE',
      order: 1000,
      assignee: 'Alex (Lead)',
      labelsJson: JSON.stringify(['printing', 'zpl', 'hardware']),
      githubIssueNumber: 151,
      githubIssueUrl: 'https://github.com/nexus-agency/apex-erp-core/issues/151',
      githubSyncStatus: 'SYNCED',
      projectId: projErp.id,
      milestoneId: msErpV2.id,
      startDate: addDays(5),
      dueDate: addDays(15),
    },
  });

  // 6. Create Direct Client Portal Tickets (Replacing WhatsApp/Spreadsheets)
  await prisma.clientTicket.create({
    data: {
      ticketNumber: 101,
      title: 'Dispatch driver tablet freezes when rotating screen during signature capture',
      description: 'When our delivery drivers rotate the Samsung ActiveTab from portrait to landscape while the customer is signing on the canvas, the signature clears and the submit button locks up.',
      type: 'BUG',
      severity: 'HIGH',
      status: 'OPEN',
      attachmentsJson: JSON.stringify(['/demo-tablet-freeze.svg']),
      devNotes: 'Investigating canvas resize listener in SignaturePad component.',
      clientId: clientApex.id,
      projectId: projErp.id,
    },
  });

  await prisma.clientTicket.create({
    data: {
      ticketNumber: 102,
      title: 'Add CSV & PDF export for daily customs clearance manifest',
      description: 'Our customs broker needs a single-click export of all international shipments grouped by HS code every afternoon at 4 PM.',
      type: 'FEATURE_REQUEST',
      severity: 'NORMAL',
      status: 'IN_REVIEW',
      attachmentsJson: JSON.stringify([]),
      devNotes: 'Scheduled for v2.4 milestone after scanner release.',
      clientId: clientApex.id,
      projectId: projErp.id,
    },
  });

  await prisma.clientTicket.create({
    data: {
      ticketNumber: 103,
      title: 'EUR/CHF settlement rounding discrepancy on 4-decimal FX rates',
      description: 'Batch #88412 showed a 0.02 CHF rounding delta when converting sub-cent fee rebates using Swiss Interbank mid-market rates.',
      type: 'BUG',
      severity: 'BLOCKER',
      status: 'OPEN',
      attachmentsJson: JSON.stringify([]),
      devNotes: 'Will switch intermediate FX math to 8-decimal fixed-point Banker rounding.',
      clientId: clientVanguard.id,
      projectId: projPayment.id,
    },
  });

  await prisma.clientTicket.create({
    data: {
      ticketNumber: 104,
      title: 'Keyboard shortcut (Spacebar) to toggle measurement calipers on X-Ray view',
      description: 'Radiologists requested pressing Spacebar to quickly switch between Pan/Zoom and Millimeter Caliper tool without moving the mouse to the top toolbar.',
      type: 'CHANGE_REQUEST',
      severity: 'LOW',
      status: 'IN_PROGRESS',
      attachmentsJson: JSON.stringify([]),
      devNotes: 'Implemented in staging branch; ready for clinical QA this week.',
      clientId: clientNova.id,
      projectId: projMedPortal.id,
      convertedTaskId: task1.id,
    },
  });

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
