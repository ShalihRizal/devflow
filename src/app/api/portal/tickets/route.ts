import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { pushTaskToGitHubIssue } from '@/lib/github-sync';

const ALLOWED_TICKET_TYPES = new Set([
  'BUG',
  'FEATURE_REQUEST',
  'CHANGE_REQUEST',
  'GENERAL_INQUIRY',
]);
const ALLOWED_SEVERITIES = new Set(['LOW', 'NORMAL', 'HIGH', 'BLOCKER']);
const ALLOWED_STATUSES = new Set([
  'OPEN',
  'IN_REVIEW',
  'NEEDS_INFO',
  'IN_PROGRESS',
  'READY_FOR_QA',
  'RESOLVED',
  'REJECTED',
  'CLOSED',
]);
const ALLOWED_VISIBILITIES = new Set(['DEPARTMENT', 'SHARED']);

function parseAttachments(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is string =>
        typeof item === 'string' &&
        (item.startsWith('/uploads/') || item.startsWith('/demo-'))
    );
  } catch {
    return [];
  }
}

function formatUpdate(u: any) {
  return {
    id: u.id,
    ticketId: u.ticketId,
    authorName: u.authorName,
    kind: u.kind,
    visibility: u.visibility,
    message: u.message,
    createdAt: u.createdAt.toISOString(),
  };
}

/**
 * Strips engineering-only internalNotes and INTERNAL_ONLY timeline entries
 * before returning request data to a department portal view.
 */
function formatTicketForPortal(t: any) {
  const visibleUpdates = Array.isArray(t.updates)
    ? t.updates
        .filter((u: any) => u.visibility !== 'INTERNAL_ONLY')
        .map(formatUpdate)
    : [];

  return {
    id: t.id,
    ticketNumber: t.ticketNumber,
    title: t.title,
    description: t.description,
    type: t.type,
    severity: t.severity,
    status: t.status,
    visibility: t.visibility || 'DEPARTMENT',
    assignedEngineer: t.assignedEngineer || null,
    attachments: parseAttachments(t.attachmentsJson),
    devNotes: t.devNotes || null,
    decisionReason: t.decisionReason || null,
    updates: visibleUpdates,
    clientId: t.clientId,
    client: t.client,
    projectId: t.projectId,
    project: t.project,
    convertedTaskId: t.convertedTaskId,
    convertedTask: t.convertedTask,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/**
 * Engineering triage view includes internal engineering notes and full update history.
 */
function formatTicketForEngineering(t: any) {
  return {
    ...formatTicketForPortal(t),
    internalNotes: t.internalNotes || null,
    updates: Array.isArray(t.updates) ? t.updates.map(formatUpdate) : [],
  };
}

const ticketInclude = {
  client: true,
  project: {
    include: {
      githubAccount: {
        select: { id: true, label: true, username: true },
      },
    },
  },
  convertedTask: {
    select: {
      id: true,
      title: true,
      status: true,
      githubIssueNumber: true,
      githubIssueUrl: true,
    },
  },
  updates: {
    orderBy: { createdAt: 'asc' as const },
  },
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const accessKey = searchParams.get('accessKey');

    if (accessKey) {
      const client = await prisma.client.findUnique({
        where: { accessKey },
        include: {
          projects: true,
        },
      });

      if (!client) {
        return NextResponse.json(
          { error: 'Invalid Department Portal Access Key' },
          { status: 404 }
        );
      }

      // Visibility model: department's own requests OR shared workspace requests.
      const tickets = await prisma.clientTicket.findMany({
        where: {
          OR: [{ clientId: client.id }, { visibility: 'SHARED' }],
        },
        orderBy: { createdAt: 'desc' },
        include: ticketInclude,
      });

      return NextResponse.json({
        client,
        tickets: tickets.map(formatTicketForPortal),
      });
    }

    const tickets = await prisma.clientTicket.findMany({
      orderBy: { createdAt: 'desc' },
      include: ticketInclude,
    });

    return NextResponse.json({
      tickets: tickets.map(formatTicketForEngineering),
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Failed to load requests';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      accessKey,
      clientId: rawClientId,
      projectId,
      title,
      description,
      type,
      severity,
      visibility,
      attachments,
    } = body;

    let resolvedClient: { id: string; name: string; company: string | null } | null =
      null;
    if (typeof accessKey === 'string' && accessKey.trim()) {
      // Never honor rawClientId overrides when portal accessKey is supplied.
      const keyClient = await prisma.client.findUnique({
        where: { accessKey: accessKey.trim() },
        select: { id: true, name: true, company: true },
      });
      if (!keyClient) {
        return NextResponse.json(
          { error: 'Invalid Department Access Key' },
          { status: 403 }
        );
      }
      resolvedClient = keyClient;
    } else if (typeof rawClientId === 'string' && rawClientId.trim()) {
      resolvedClient = await prisma.client.findUnique({
        where: { id: rawClientId.trim() },
        select: { id: true, name: true, company: true },
      });
    }

    if (
      !resolvedClient ||
      !projectId ||
      typeof title !== 'string' ||
      !title.trim() ||
      typeof description !== 'string' ||
      !description.trim()
    ) {
      return NextResponse.json(
        {
          error:
            'Department, target project, title, and description are required.',
        },
        { status: 400 }
      );
    }

    const targetProject = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!targetProject) {
      return NextResponse.json(
        { error: 'Selected project was not found.' },
        { status: 404 }
      );
    }

    const resolvedType = ALLOWED_TICKET_TYPES.has(type) ? type : 'BUG';
    const resolvedSeverity = ALLOWED_SEVERITIES.has(severity)
      ? severity
      : 'NORMAL';
    const resolvedVisibility = ALLOWED_VISIBILITIES.has(visibility)
      ? visibility
      : 'DEPARTMENT';
    const safeAttachments = Array.isArray(attachments)
      ? attachments.filter(
          (item): item is string =>
            typeof item === 'string' &&
            (item.startsWith('/uploads/') || item.startsWith('/demo-'))
        )
      : [];

    const lastTicket = await prisma.clientTicket.findFirst({
      orderBy: { ticketNumber: 'desc' },
      select: { ticketNumber: true },
    });
    const nextNumber = (lastTicket?.ticketNumber ?? 100) + 1;

    const created = await prisma.clientTicket.create({
      data: {
        ticketNumber: nextNumber,
        title: title.trim(),
        description: description.trim(),
        type: resolvedType,
        severity: resolvedSeverity,
        status: 'OPEN',
        visibility: resolvedVisibility,
        attachmentsJson: JSON.stringify(safeAttachments),
        clientId: resolvedClient.id,
        projectId,
        updates: {
          create: {
            authorName: resolvedClient.company || resolvedClient.name,
            kind: 'SYSTEM',
            visibility: 'DEPARTMENT_VISIBLE',
            message: `Request #${nextNumber} submitted (${
              resolvedVisibility === 'SHARED'
                ? 'Shared workspace visibility'
                : 'Department-scoped visibility'
            }).`,
          },
        },
      },
      include: ticketInclude,
    });

    return NextResponse.json({
      ticket: accessKey
        ? formatTicketForPortal(created)
        : formatTicketForEngineering(created),
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Failed to submit request';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      action,
      accessKey,
      status,
      severity,
      visibility,
      assignedEngineer,
      projectId,
      devNotes,
      internalNotes,
      decisionReason,
      message,
      updateVisibility,
      kind,
      authorName,
      pushToGitHub,
    } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json(
        { error: 'Request id is required' },
        { status: 400 }
      );
    }

    const existing = await prisma.clientTicket.findUnique({
      where: { id },
      include: { client: true, project: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Department request not found' },
        { status: 404 }
      );
    }

    // 1. Atomic Promotion to Engineering Task (Duplicate-safe)
    if (action === 'CONVERT_TO_TASK') {
      if (existing.convertedTaskId) {
        return NextResponse.json(
          {
            error:
              'This department request has already been promoted to an engineering task.',
          },
          { status: 409 }
        );
      }

      if (existing.status === 'REJECTED' || existing.status === 'CLOSED') {
        return NextResponse.json(
          {
            error:
              'Rejected or closed requests cannot be promoted unless reopened first.',
          },
          { status: 400 }
        );
      }

      const targetProjectId =
        typeof projectId === 'string' && projectId.trim()
          ? projectId.trim()
          : existing.projectId;
      const targetAssignee =
        typeof assignedEngineer === 'string' && assignedEngineer.trim()
          ? assignedEngineer.trim()
          : existing.assignedEngineer || null;

      const priorityMap: Record<string, string> = {
        LOW: 'LOW',
        NORMAL: 'MEDIUM',
        HIGH: 'HIGH',
        BLOCKER: 'URGENT',
      };
      const typeMap: Record<string, string> = {
        BUG: 'BUG',
        FEATURE_REQUEST: 'FEATURE',
        CHANGE_REQUEST: 'TASK',
        GENERAL_INQUIRY: 'TASK',
      };

      const txResult = await prisma.$transaction(async (tx) => {
        const fresh = await tx.clientTicket.findUnique({
          where: { id },
          include: { client: true },
        });
        if (!fresh) throw new Error('NOT_FOUND');
        if (fresh.convertedTaskId) throw new Error('ALREADY_PROMOTED');

        const createdTask = await tx.task.create({
          data: {
            title: `[Dept #${fresh.ticketNumber}] ${fresh.title}`,
            description: `${fresh.description}\n\n---\n**Submitted via Department Request Portal** by ${fresh.client.name} (${fresh.client.company || 'Internal Department'})`,
            status: 'TODO',
            priority: priorityMap[fresh.severity] || 'MEDIUM',
            type: typeMap[fresh.type] || 'BUG',
            order: 500,
            assignee: targetAssignee,
            labelsJson: JSON.stringify([
              'dept-portal',
              fresh.type.toLowerCase(),
            ]),
            projectId: targetProjectId,
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
            subtasks: {
              create: [
                {
                  title: `Triage & reproduce department request #${fresh.ticketNumber}`,
                  completed: true,
                  order: 1,
                },
                {
                  title: 'Implement fix / feature & verify delivery',
                  completed: false,
                  order: 2,
                },
              ],
            },
          },
        });

        const updatedTicket = await tx.clientTicket.update({
          where: { id: fresh.id },
          data: {
            status: 'IN_PROGRESS',
            projectId: targetProjectId,
            assignedEngineer: targetAssignee,
            convertedTaskId: createdTask.id,
            updates: {
              create: {
                authorName: targetAssignee || 'Engineering Team',
                kind: 'SYSTEM',
                visibility: 'DEPARTMENT_VISIBLE',
                message: `Accepted and promoted to engineering task "${createdTask.title}".`,
              },
            },
          },
          include: ticketInclude,
        });

        return { task: createdTask, ticket: updatedTicket };
      });

      let githubPushWarning: string | undefined;
      if (pushToGitHub) {
        try {
          await pushTaskToGitHubIssue(txResult.task.id);
        } catch (err: unknown) {
          githubPushWarning =
            err instanceof Error
              ? err.message
              : 'Task promoted locally, but GitHub push failed.';
        }
      }

      const finalTicket = await prisma.clientTicket.findUnique({
        where: { id },
        include: ticketInclude,
      });

      return NextResponse.json({
        ticket: formatTicketForEngineering(finalTicket || txResult.ticket),
        ...(githubPushWarning ? { warning: githubPushWarning } : {}),
      });
    }

    // 2. Add Update (Department-Visible Reply/Update OR Engineering-Only Internal Note)
    if (action === 'ADD_UPDATE') {
      if (typeof message !== 'string' || !message.trim()) {
        return NextResponse.json(
          { error: 'Update message cannot be empty.' },
          { status: 400 }
        );
      }

      // Portal caller (accessKey provided): enforce ownership or SHARED scope & block internal note access
      if (typeof accessKey === 'string' && accessKey.trim()) {
        const portalClient = await prisma.client.findUnique({
          where: { accessKey: accessKey.trim() },
          select: { id: true, name: true, company: true },
        });
        if (
          !portalClient ||
          (existing.clientId !== portalClient.id &&
            existing.visibility !== 'SHARED')
        ) {
          return NextResponse.json(
            { error: 'Not authorized to comment on this request.' },
            { status: 403 }
          );
        }

        const nextStatus =
          existing.status === 'NEEDS_INFO' ? 'IN_REVIEW' : existing.status;

        const updatedPortalTicket = await prisma.clientTicket.update({
          where: { id },
          data: {
            status: nextStatus,
            updates: {
              create: {
                authorName: portalClient.company || portalClient.name,
                kind: 'DEPARTMENT_UPDATE',
                visibility: 'DEPARTMENT_VISIBLE',
                message: message.trim(),
              },
            },
          },
          include: ticketInclude,
        });

        return NextResponse.json({
          ticket: formatTicketForPortal(updatedPortalTicket),
        });
      }

      const vis =
        updateVisibility === 'INTERNAL_ONLY'
          ? 'INTERNAL_ONLY'
          : 'DEPARTMENT_VISIBLE';
      const entryKind =
        vis === 'INTERNAL_ONLY'
          ? 'INTERNAL_NOTE'
          : kind === 'CLARIFICATION_REQUEST'
          ? 'CLARIFICATION_REQUEST'
          : 'DEPARTMENT_UPDATE';

      const updatedTicket = await prisma.clientTicket.update({
        where: { id },
        data: {
          ...(vis === 'DEPARTMENT_VISIBLE'
            ? { devNotes: message.trim() }
            : { internalNotes: message.trim() }),
          ...(entryKind === 'CLARIFICATION_REQUEST' &&
          !['RESOLVED', 'REJECTED', 'CLOSED'].includes(existing.status)
            ? { status: 'NEEDS_INFO', decisionReason: message.trim() }
            : {}),
          updates: {
            create: {
              authorName:
                (typeof authorName === 'string' && authorName.trim()) ||
                existing.assignedEngineer ||
                'Engineering Team',
              kind: entryKind,
              visibility: vis,
              message: message.trim(),
            },
          },
        },
        include: ticketInclude,
      });

      return NextResponse.json({
        ticket: formatTicketForEngineering(updatedTicket),
      });
    }

    // 3. Explicit Triage Lifecycle Decisions
    if (action === 'ACCEPT') {
      const nextStatus = existing.convertedTaskId ? 'IN_PROGRESS' : 'IN_REVIEW';
      const note =
        typeof decisionReason === 'string' && decisionReason.trim()
          ? decisionReason.trim()
          : 'Accepted for engineering triage and scheduling.';
      const updated = await prisma.clientTicket.update({
        where: { id },
        data: {
          status: nextStatus,
          decisionReason: note,
          devNotes: note,
          updates: {
            create: {
              authorName: existing.assignedEngineer || 'Engineering Team',
              kind: 'DECISION',
              visibility: 'DEPARTMENT_VISIBLE',
              message: note,
            },
          },
        },
        include: ticketInclude,
      });
      return NextResponse.json({ ticket: formatTicketForEngineering(updated) });
    }

    if (action === 'REJECT') {
      if (typeof decisionReason !== 'string' || !decisionReason.trim()) {
        return NextResponse.json(
          { error: 'Please provide an explanation when rejecting a request.' },
          { status: 400 }
        );
      }
      const updated = await prisma.clientTicket.update({
        where: { id },
        data: {
          status: 'REJECTED',
          decisionReason: decisionReason.trim(),
          devNotes: decisionReason.trim(),
          updates: {
            create: {
              authorName: existing.assignedEngineer || 'Engineering Team',
              kind: 'DECISION',
              visibility: 'DEPARTMENT_VISIBLE',
              message: `Request declined: ${decisionReason.trim()}`,
            },
          },
        },
        include: ticketInclude,
      });
      return NextResponse.json({ ticket: formatTicketForEngineering(updated) });
    }

    if (action === 'REQUEST_CLARIFICATION') {
      const question =
        typeof decisionReason === 'string' && decisionReason.trim()
          ? decisionReason.trim()
          : typeof message === 'string' && message.trim()
          ? message.trim()
          : '';
      if (!question) {
        return NextResponse.json(
          {
            error:
              'Please describe what clarification is needed from the department.',
          },
          { status: 400 }
        );
      }
      const updated = await prisma.clientTicket.update({
        where: { id },
        data: {
          status: 'NEEDS_INFO',
          decisionReason: question,
          devNotes: question,
          updates: {
            create: {
              authorName: existing.assignedEngineer || 'Engineering Team',
              kind: 'CLARIFICATION_REQUEST',
              visibility: 'DEPARTMENT_VISIBLE',
              message: `Clarification needed: ${question}`,
            },
          },
        },
        include: ticketInclude,
      });
      return NextResponse.json({ ticket: formatTicketForEngineering(updated) });
    }

    if (action === 'REOPEN') {
      const updated = await prisma.clientTicket.update({
        where: { id },
        data: {
          status: existing.convertedTaskId ? 'IN_PROGRESS' : 'OPEN',
          updates: {
            create: {
              authorName: existing.assignedEngineer || 'Engineering Team',
              kind: 'SYSTEM',
              visibility: 'DEPARTMENT_VISIBLE',
              message: 'Request reopened for engineering review.',
            },
          },
        },
        include: ticketInclude,
      });
      return NextResponse.json({ ticket: formatTicketForEngineering(updated) });
    }

    // 4. General Validated Field Updates
    if (status !== undefined && !ALLOWED_STATUSES.has(status)) {
      return NextResponse.json(
        { error: 'Invalid request status.' },
        { status: 400 }
      );
    }
    if (severity !== undefined && !ALLOWED_SEVERITIES.has(severity)) {
      return NextResponse.json(
        { error: 'Invalid request severity.' },
        { status: 400 }
      );
    }
    if (visibility !== undefined && !ALLOWED_VISIBILITIES.has(visibility)) {
      return NextResponse.json(
        { error: 'Invalid visibility value.' },
        { status: 400 }
      );
    }
    if (projectId !== undefined) {
      const projExists = await prisma.project.findUnique({
        where: { id: projectId },
        select: { id: true },
      });
      if (!projExists) {
        return NextResponse.json(
          { error: 'Target project not found.' },
          { status: 404 }
        );
      }
    }

    const updated = await prisma.clientTicket.update({
      where: { id },
      data: {
        ...(status !== undefined && { status }),
        ...(severity !== undefined && { severity }),
        ...(visibility !== undefined && { visibility }),
        ...(assignedEngineer !== undefined && {
          assignedEngineer:
            typeof assignedEngineer === 'string' && assignedEngineer.trim()
              ? assignedEngineer.trim()
              : null,
        }),
        ...(projectId !== undefined && { projectId }),
        ...(devNotes !== undefined && { devNotes }),
        ...(internalNotes !== undefined && { internalNotes }),
        ...(decisionReason !== undefined && { decisionReason }),
        ...(status !== undefined && status !== existing.status
          ? {
              updates: {
                create: {
                  authorName: existing.assignedEngineer || 'Engineering Team',
                  kind: 'SYSTEM',
                  visibility: 'DEPARTMENT_VISIBLE',
                  message: `Status changed from ${existing.status.replace(
                    /_/g,
                    ' '
                  )} to ${status.replace(/_/g, ' ')}.`,
                },
              },
            }
          : {}),
      },
      include: ticketInclude,
    });

    return NextResponse.json({ ticket: formatTicketForEngineering(updated) });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'ALREADY_PROMOTED') {
      return NextResponse.json(
        {
          error:
            'This department request has already been promoted to an engineering task.',
        },
        { status: 409 }
      );
    }
    const msg =
      error instanceof Error ? error.message : 'Failed to update request';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
