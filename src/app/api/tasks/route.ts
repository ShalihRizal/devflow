import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

function formatTask(t: any) {
  let labels: string[] = [];
  try {
    labels = JSON.parse(t.labelsJson || '[]');
  } catch {
    labels = [];
  }

  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    type: t.type,
    order: t.order,
    assignee: t.assignee,
    labels,
    githubIssueNumber: t.githubIssueNumber,
    githubIssueUrl: t.githubIssueUrl,
    githubPrUrl: t.githubPrUrl,
    githubSyncStatus: t.githubSyncStatus,
    projectId: t.projectId,
    project: t.project,
    milestoneId: t.milestoneId,
    milestone: t.milestone,
    subtasks: t.subtasks || [],
    originTicket: t.originTicket
      ? {
          id: t.originTicket.id,
          ticketNumber: t.originTicket.ticketNumber,
          clientName:
            t.originTicket.client?.company ||
            t.originTicket.client?.name ||
            'Department',
          status: t.originTicket.status,
        }
      : null,
    startDate: t.startDate ? t.startDate.toISOString() : null,
    dueDate: t.dueDate ? t.dueDate.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

const taskInclude = {
  project: {
    include: {
      githubAccount: {
        select: { id: true, label: true, username: true, avatarUrl: true },
      },
      client: true,
    },
  },
  milestone: true,
  subtasks: {
    orderBy: { order: 'asc' as const },
  },
  originTicket: {
    include: {
      client: true,
    },
  },
};

export async function GET() {
  try {
    const tasks = await prisma.task.findMany({
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
      include: taskInclude,
    });

    return NextResponse.json({
      tasks: tasks.map(formatTask),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch tasks';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title,
      description,
      status,
      priority,
      type,
      projectId,
      milestoneId,
      assignee,
      labels,
      startDate,
      dueDate,
      subtasks,
    } = body;

    if (!title || !projectId) {
      return NextResponse.json(
        { error: 'Title and projectId are required' },
        { status: 400 }
      );
    }

    const existingInCol = await prisma.task.findMany({
      where: { status: status || 'TODO' },
      select: { order: true },
    });
    const maxOrder = existingInCol.reduce(
      (max, item) => Math.max(max, item.order),
      0
    );

    const created = await prisma.task.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        status: status || 'TODO',
        priority: priority || 'MEDIUM',
        type: type || 'TASK',
        order: maxOrder + 1000,
        projectId,
        milestoneId: milestoneId || null,
        assignee: assignee?.trim() || 'Alex (Lead)',
        labelsJson: JSON.stringify(Array.isArray(labels) ? labels : []),
        startDate: startDate ? new Date(startDate) : null,
        dueDate: dueDate ? new Date(dueDate) : null,
        githubSyncStatus: 'LOCAL',
        ...(Array.isArray(subtasks) &&
          subtasks.length > 0 && {
            subtasks: {
              create: subtasks.map((st: string, idx: number) => ({
                title: st.trim(),
                completed: false,
                order: idx + 1,
              })),
            },
          }),
      },
      include: taskInclude,
    });

    return NextResponse.json({ task: formatTask(created) });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to create task';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      title,
      description,
      status,
      priority,
      type,
      order,
      projectId,
      milestoneId,
      assignee,
      labels,
      startDate,
      dueDate,
    } = body;

    if (!id) {
      return NextResponse.json({ error: 'Task id is required' }, { status: 400 });
    }

    const existingTask = await prisma.task.findUnique({
      where: { id },
      include: { originTicket: true },
    });
    if (!existingTask) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 });
    }

    const updated = await prisma.task.update({
      where: { id },
      data: {
        ...(title !== undefined && { title: title.trim() }),
        ...(description !== undefined && { description }),
        ...(status !== undefined && { status }),
        ...(priority !== undefined && { priority }),
        ...(type !== undefined && { type }),
        ...(order !== undefined && { order: Number(order) }),
        ...(projectId !== undefined && { projectId }),
        ...(milestoneId !== undefined && { milestoneId: milestoneId || null }),
        ...(assignee !== undefined && { assignee }),
        ...(labels !== undefined && {
          labelsJson: JSON.stringify(Array.isArray(labels) ? labels : []),
        }),
        ...(startDate !== undefined && {
          startDate: startDate ? new Date(startDate) : null,
        }),
        ...(dueDate !== undefined && {
          dueDate: dueDate ? new Date(dueDate) : null,
        }),
      },
      include: taskInclude,
    });

    // Explicit origin request synchronization:
    // Only sync when task status actually transitions, and NEVER overwrite REJECTED/CLOSED or NEEDS_INFO on unrelated moves.
    if (
      status !== undefined &&
      status !== existingTask.status &&
      updated.originTicket &&
      !['REJECTED', 'CLOSED'].includes(updated.originTicket.status)
    ) {
      const currentTicketStatus = updated.originTicket.status;
      let nextTicketStatus: string | null = null;
      let syncMessage: string | null = null;

      if (status === 'DONE' && currentTicketStatus !== 'RESOLVED') {
        nextTicketStatus = 'RESOLVED';
        syncMessage =
          'Linked engineering task marked Done; request status updated to Resolved.';
      } else if (
        status === 'CLIENT_QA' &&
        !['READY_FOR_QA', 'RESOLVED'].includes(currentTicketStatus)
      ) {
        nextTicketStatus = 'READY_FOR_QA';
        syncMessage =
          'Linked engineering task moved to QA review; request is Ready for Verification.';
      } else if (
        (status === 'IN_PROGRESS' || status === 'CODE_REVIEW') &&
        currentTicketStatus !== 'IN_PROGRESS'
      ) {
        nextTicketStatus = 'IN_PROGRESS';
        syncMessage =
          'Engineering work active on linked task; request is In Progress.';
      } else if (
        (status === 'BACKLOG' || status === 'TODO') &&
        (currentTicketStatus === 'IN_PROGRESS' ||
          currentTicketStatus === 'READY_FOR_QA')
      ) {
        nextTicketStatus = 'IN_REVIEW';
        syncMessage =
          'Linked engineering task returned to backlog/queue; request set to In Review.';
      }

      if (nextTicketStatus) {
        await prisma.clientTicket.update({
          where: { id: updated.originTicket.id },
          data: {
            status: nextTicketStatus,
            updates: syncMessage
              ? {
                  create: {
                    authorName: 'Workflow Sync',
                    kind: 'SYSTEM',
                    visibility: 'DEPARTMENT_VISIBLE',
                    message: syncMessage,
                  },
                }
              : undefined,
          },
        });
      }
    }

    return NextResponse.json({ task: formatTask(updated) });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update task';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Task id required' }, { status: 400 });
    }

    await prisma.task.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete task';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
