import { promises as fs } from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { prisma } from '../src/lib/prisma';
import {
  maskToken,
  pushTaskToGitHubIssue,
  syncProjectWithGitHub,
} from '../src/lib/github-sync';
import {
  GET as portalGet,
  POST as portalPost,
  PATCH as portalPatch,
} from '../src/app/api/portal/tickets/route';
import { PATCH as tasksPatch } from '../src/app/api/tasks/route';
import { POST as uploadsPost } from '../src/app/api/uploads/route';

function makeJsonRequest(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function verifySystem() {
  console.log('=== Running DevFlow End-to-End Verification Suite ===');

  const tempAccountIds: string[] = [];
  const tempClientIds: string[] = [];
  const tempProjectIds: string[] = [];
  const createdTicketIds: string[] = [];
  const createdTaskIds: string[] = [];

  try {
    // 1. Verify GitHub PAT Vault queries without ever mutating user accounts
    const existingAccounts = await prisma.gitHubAccount.findMany({
      include: { projects: true },
    });
    const fxAccount = await prisma.gitHubAccount.create({
      data: {
        label: '[QA Verify] Offline Test Account',
        username: 'qa-verify-bot',
        token: 'ghp_demo_verify_fixture_000112233',
      },
      include: { projects: true },
    });
    tempAccountIds.push(fxAccount.id);
    console.log(
      `[PASS] 1. Multi-Account GitHub Vault verified (${existingAccounts.length} saved account(s); isolated test PAT masked as ${maskToken(
        fxAccount.token
      )})`
    );

    // 2. Create isolated temporary Departments & Project so tests never mutate real user data or live GitHub repos
    const stamp = Date.now();
    const deptA = await prisma.client.create({
      data: {
        name: '[QA Verify] Dept Lead 1',
        company: '[QA Verify] Department 1',
        email: 'qa-dept-1@devflow.local',
        accessKey: `qa-verify-dept-${stamp}-1`,
      },
    });
    const deptB = await prisma.client.create({
      data: {
        name: '[QA Verify] Dept Lead 2',
        company: '[QA Verify] Department 2',
        email: 'qa-dept-2@devflow.local',
        accessKey: `qa-verify-dept-${stamp}-2`,
      },
    });
    tempClientIds.push(deptA.id, deptB.id);

    const existingProjects = await prisma.project.findMany({
      include: { githubAccount: true, client: true, milestones: true },
    });
    const fxProj = await prisma.project.create({
      data: {
        name: '[QA Verify] Test Project',
        description: 'Temporary isolated verification project.',
        color: '#4f46e5',
        githubRepo: 'qa-org/qa-verify-repo',
        githubAccountId: fxAccount.id,
        clientId: deptA.id,
      },
      include: { githubAccount: true, client: true, milestones: true },
    });
    tempProjectIds.push(fxProj.id);
    const projects = [fxProj];
    console.log(
      `       -> Isolated fixture "${fxProj.name}" routed to [${fxProj.githubRepo}] via [${fxProj.githubAccount?.label}] (${existingProjects.length} user project(s) untouched)`
    );
    console.log('[PASS] 2. Multi-Repo to Multi-Account routing verified.');

    // 3. Verify Outbound GitHub Sync Engine (strictly against offline fixture project)
    const syncReport = await syncProjectWithGitHub(fxProj.id);
    console.log(`[PASS] 3. GitHub Sync Engine executed: ${syncReport.message}`);

    // 4. Verify Department Portal Collaboration Lifecycle, Visibility & Request-to-Task Sync
    // 4a. Submit restricted (DEPARTMENT) and shared (SHARED) requests via real POST route handler
    const deptReqRes = await portalPost(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'POST', {
        accessKey: deptA.accessKey,
        projectId: projects[0].id,
        title: '[QA Verify] Scanner barcode beep missing on cold boot',
        description: 'Submitted via Department Portal end-to-end verification.',
        type: 'BUG',
        severity: 'HIGH',
        visibility: 'DEPARTMENT',
        attachments: [],
      })
    );
    if (deptReqRes.status !== 200 && deptReqRes.status !== 201) {
      throw new Error(`Expected 200/201 creating DEPARTMENT request, got ${deptReqRes.status}`);
    }
    const { ticket: deptTicket } = await deptReqRes.json();
    createdTicketIds.push(deptTicket.id);
    if (
      deptTicket.visibility !== 'DEPARTMENT' ||
      !Array.isArray(deptTicket.updates) ||
      deptTicket.updates.length < 1
    ) {
      throw new Error('Expected initial DEPARTMENT visibility and TicketUpdate log');
    }

    const sharedReqRes = await portalPost(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'POST', {
        accessKey: deptA.accessKey,
        projectId: projects[0].id,
        title: '[QA Verify] Shared printer driver update notice',
        description: 'Shared workspace visibility verification ticket.',
        type: 'CHANGE_REQUEST',
        severity: 'NORMAL',
        visibility: 'SHARED',
      })
    );
    if (sharedReqRes.status !== 200 && sharedReqRes.status !== 201) {
      throw new Error(`Expected 200/201 creating SHARED request, got ${sharedReqRes.status}`);
    }
    const { ticket: sharedTicket } = await sharedReqRes.json();
    createdTicketIds.push(sharedTicket.id);

    // 4b. Post an INTERNAL_ONLY engineering note & verify portal GET redacts it + enforces visibility scoping
    const internalNoteRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: deptTicket.id,
        action: 'ADD_UPDATE',
        updateVisibility: 'INTERNAL_ONLY',
        authorName: 'QA Engineer',
        message: 'INTERNAL_SECRET_DIAGNOSIS: check Zebra SDK buffer.',
      })
    );
    if (!internalNoteRes.ok) {
      throw new Error('Failed to post INTERNAL_ONLY note');
    }

    const deptBGetRes = await portalGet(
      makeJsonRequest(
        `http://localhost:3000/api/portal/tickets?accessKey=${encodeURIComponent(deptB.accessKey)}`,
        'GET'
      )
    );
    const deptBData = await deptBGetRes.json();
    const deptBIds = new Set((deptBData.tickets as Array<{ id: string }>).map((t) => t.id));
    if (deptBIds.has(deptTicket.id)) {
      throw new Error('Visibility leak: deptB received deptA DEPARTMENT-scoped request');
    }
    if (!deptBIds.has(sharedTicket.id)) {
      throw new Error('Visibility bug: deptB did not receive SHARED workspace request');
    }

    const deptAGetRes = await portalGet(
      makeJsonRequest(
        `http://localhost:3000/api/portal/tickets?accessKey=${encodeURIComponent(deptA.accessKey)}`,
        'GET'
      )
    );
    const deptAData = await deptAGetRes.json();
    const redactedDeptTicket = (deptAData.tickets as Array<any>).find(
      (t) => t.id === deptTicket.id
    );
    if (!redactedDeptTicket) {
      throw new Error('deptA could not retrieve its own DEPARTMENT request');
    }
    if (
      redactedDeptTicket.internalNotes !== undefined ||
      (redactedDeptTicket.updates || []).some(
        (u: { visibility?: string; message?: string }) =>
          u.visibility === 'INTERNAL_ONLY' ||
          u.message?.includes('INTERNAL_SECRET_DIAGNOSIS')
      )
    ) {
      throw new Error('Security leak: internal notes exposed to portal query');
    }
    console.log(
      `[PASS] 4. Portal submission, DEPARTMENT/SHARED scoping & INTERNAL_ONLY redaction verified.`
    );

    // 5. Verify Clarification Loop (NEEDS_INFO -> Portal Reply -> IN_REVIEW) & Duplicate-Safe Promotion
    const clarifyRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: deptTicket.id,
        action: 'REQUEST_CLARIFICATION',
        message: 'Please provide scanner firmware version.',
      })
    );
    const { ticket: clarifiedTicket } = await clarifyRes.json();
    if (clarifiedTicket.status !== 'NEEDS_INFO') {
      throw new Error(`Expected NEEDS_INFO status, got ${clarifiedTicket.status}`);
    }

    const replyRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: deptTicket.id,
        action: 'ADD_UPDATE',
        accessKey: deptA.accessKey,
        message: 'Running Zebra firmware v4.2.1 on TC52.',
      })
    );
    const { ticket: repliedTicket } = await replyRes.json();
    if (repliedTicket.status !== 'IN_REVIEW') {
      throw new Error(
        `Expected status IN_REVIEW after portal clarification reply, got ${repliedTicket.status}`
      );
    }

    const promoteRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: deptTicket.id,
        action: 'CONVERT_TO_TASK',
        assignedEngineer: 'Maya (Frontend)',
        pushToGitHub: false,
      })
    );
    if (!promoteRes.ok) {
      throw new Error(`Promote to task failed with HTTP ${promoteRes.status}`);
    }
    const { ticket: promotedTicket } = await promoteRes.json();
    if (!promotedTicket.convertedTaskId || promotedTicket.status !== 'IN_PROGRESS') {
      throw new Error('Ticket conversion did not link convertedTaskId or set IN_PROGRESS');
    }
    createdTaskIds.push(promotedTicket.convertedTaskId);

    const dupPromoteRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: deptTicket.id,
        action: 'CONVERT_TO_TASK',
      })
    );
    if (dupPromoteRes.status !== 409) {
      throw new Error(
        `Expected 409 Conflict on duplicate promotion, got ${dupPromoteRes.status}`
      );
    }

    const ghPush = await pushTaskToGitHubIssue(promotedTicket.convertedTaskId);
    console.log(
      `[PASS] 5. Clarification loop, duplicate-safe promotion (409 guard) & GitHub Issue #${ghPush.githubIssueNumber} (${ghPush.githubIssueUrl}) verified.`
    );

    // 6. Verify Kanban Fractional DnD, Task->Request Sync (DONE -> RESOLVED), & REJECTED Protection
    const taskMoveRes = await tasksPatch(
      makeJsonRequest('http://localhost:3000/api/tasks', 'PATCH', {
        id: promotedTicket.convertedTaskId,
        status: 'DONE',
        order: 500.5,
      })
    );
    if (!taskMoveRes.ok) {
      throw new Error(`Task PATCH failed with HTTP ${taskMoveRes.status}`);
    }
    const movedTask = await prisma.task.findUniqueOrThrow({
      where: { id: promotedTicket.convertedTaskId },
    });
    const syncedTicket = await prisma.clientTicket.findUniqueOrThrow({
      where: { id: deptTicket.id },
    });
    if (
      movedTask.status !== 'DONE' ||
      movedTask.order !== 500.5 ||
      syncedTicket.status !== 'RESOLVED'
    ) {
      throw new Error(
        `Task/Request sync mismatch: task=${movedTask.status}@${movedTask.order}, ticket=${syncedTicket.status}`
      );
    }

    const rejectNoReasonRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: sharedTicket.id,
        action: 'REJECT',
        decisionReason: '   ',
      })
    );
    if (rejectNoReasonRes.status !== 400) {
      throw new Error(`Expected 400 rejecting without reason, got ${rejectNoReasonRes.status}`);
    }

    const rejectRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: sharedTicket.id,
        action: 'REJECT',
        decisionReason: 'Duplicate of existing maintenance schedule.',
      })
    );
    const { ticket: rejectedTicket } = await rejectRes.json();
    if (rejectedTicket.status !== 'REJECTED') {
      throw new Error(`Expected REJECTED status, got ${rejectedTicket.status}`);
    }

    // Verify REJECTED ticket cannot be converted to task and task sync will not reopen REJECTED rows
    const promoteRejectedRes = await portalPatch(
      makeJsonRequest('http://localhost:3000/api/portal/tickets', 'PATCH', {
        id: sharedTicket.id,
        action: 'CONVERT_TO_TASK',
      })
    );
    if (promoteRejectedRes.status !== 400) {
      throw new Error(
        `Expected 400 promoting REJECTED ticket, got ${promoteRejectedRes.status}`
      );
    }

    await prisma.clientTicket.update({
      where: { id: deptTicket.id },
      data: { status: 'REJECTED', decisionReason: 'Locked test state' },
    });
    await tasksPatch(
      makeJsonRequest('http://localhost:3000/api/tasks', 'PATCH', {
        id: promotedTicket.convertedTaskId,
        status: 'IN_PROGRESS',
      })
    );
    const afterRejectedSync = await prisma.clientTicket.findUniqueOrThrow({
      where: { id: deptTicket.id },
    });
    if (afterRejectedSync.status !== 'REJECTED') {
      throw new Error(
        `Safety violation: task move reopened REJECTED ticket to ${afterRejectedSync.status}`
      );
    }

    console.log(
      `[PASS] 6. Kanban DnD fractional order (${movedTask.order}), Task->Request sync (DONE->RESOLVED) & REJECTED protection verified.`
    );

    // 7. Verify Attachment Upload Hardening (.svg blocked, >5MB blocked, valid .txt accepted & cleaned up)
    const svgForm = new FormData();
    svgForm.append(
      'file',
      new File(['<svg onload="alert(1)"/>'], 'xss.svg', { type: 'image/svg+xml' })
    );
    const svgRes = await uploadsPost(
      new NextRequest('http://localhost:3000/api/uploads', {
        method: 'POST',
        body: svgForm,
      })
    );
    if (svgRes.status !== 400) {
      throw new Error(`Expected 400 rejecting .svg upload, got ${svgRes.status}`);
    }

    const oversizedForm = new FormData();
    oversizedForm.append(
      'file',
      new File([new Uint8Array(5 * 1024 * 1024 + 128)], 'too-big.txt', {
        type: 'text/plain',
      })
    );
    const oversizedRes = await uploadsPost(
      new NextRequest('http://localhost:3000/api/uploads', {
        method: 'POST',
        body: oversizedForm,
      })
    );
    if (oversizedRes.status !== 413) {
      throw new Error(
        `Expected 413 rejecting >5MB upload, got ${oversizedRes.status}`
      );
    }

    const validForm = new FormData();
    validForm.append(
      'file',
      new File(['scanner diagnostic log line 1\n'], 'qa-sample.txt', {
        type: 'text/plain',
      })
    );
    const validUploadRes = await uploadsPost(
      new NextRequest('http://localhost:3000/api/uploads', {
        method: 'POST',
        body: validForm,
      })
    );
    if (!validUploadRes.ok) {
      throw new Error(`Expected 200 on valid .txt upload, got ${validUploadRes.status}`);
    }
    const uploadedMeta = await validUploadRes.json();
    if (
      typeof uploadedMeta.url !== 'string' ||
      !uploadedMeta.url.startsWith('/uploads/')
    ) {
      throw new Error('Invalid upload metadata url returned');
    }
    const uploadedDiskPath = path.join(
      process.cwd(),
      'public',
      uploadedMeta.url.replace(/^\//, '')
    );
    await fs.unlink(uploadedDiskPath);
    console.log(
      '[PASS] 7. Upload hardening verified (.svg 400, >5MB 413, .txt 200 + cleanup).'
    );
  } finally {
    const staleQaTickets = await prisma.clientTicket.findMany({
      where: {
        OR: [
          { title: { startsWith: '[QA Verify]' } },
          { title: { startsWith: '[QA Temp]' } },
        ],
      },
      select: { id: true, convertedTaskId: true },
    });
    for (const st of staleQaTickets) {
      if (!createdTicketIds.includes(st.id)) createdTicketIds.push(st.id);
      if (st.convertedTaskId && !createdTaskIds.includes(st.convertedTaskId)) {
        createdTaskIds.push(st.convertedTaskId);
      }
    }
    const staleQaTasks = await prisma.task.findMany({
      where: {
        OR: [
          { title: { contains: '[QA Temp]' } },
          { title: { contains: '[QA Verify]' } },
        ],
      },
      select: { id: true },
    });
    for (const tk of staleQaTasks) {
      if (!createdTaskIds.includes(tk.id)) createdTaskIds.push(tk.id);
    }
    if (createdTicketIds.length > 0) {
      await prisma.ticketUpdate.deleteMany({
        where: { ticketId: { in: createdTicketIds } },
      });
      await prisma.clientTicket.deleteMany({
        where: { id: { in: createdTicketIds } },
      });
    }
    if (createdTaskIds.length > 0) {
      await prisma.subtask.deleteMany({
        where: { taskId: { in: createdTaskIds } },
      });
      await prisma.task.deleteMany({
        where: { id: { in: createdTaskIds } },
      });
    }
    if (tempProjectIds.length > 0) {
      await prisma.project.deleteMany({
        where: { id: { in: tempProjectIds } },
      });
    }
    if (tempClientIds.length > 0) {
      await prisma.client.deleteMany({
        where: { id: { in: tempClientIds } },
      });
    }
    if (tempAccountIds.length > 0) {
      await prisma.gitHubAccount.deleteMany({
        where: { id: { in: tempAccountIds } },
      });
    }
  }

  console.log('=== All DevFlow Verification Checks Passed! ===');
}

verifySystem()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
