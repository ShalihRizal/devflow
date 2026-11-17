import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { taskId, title } = body;

    if (!taskId || !title || !title.trim()) {
      return NextResponse.json(
        { error: 'taskId and title are required' },
        { status: 400 }
      );
    }

    const count = await prisma.subtask.count({ where: { taskId } });
    const subtask = await prisma.subtask.create({
      data: {
        taskId,
        title: title.trim(),
        completed: false,
        order: count + 1,
      },
    });

    return NextResponse.json({ subtask });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to create subtask';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, completed, title } = body;

    if (!id) {
      return NextResponse.json({ error: 'Subtask id required' }, { status: 400 });
    }

    const subtask = await prisma.subtask.update({
      where: { id },
      data: {
        ...(completed !== undefined && { completed: Boolean(completed) }),
        ...(title !== undefined && { title: title.trim() }),
      },
    });

    return NextResponse.json({ subtask });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update subtask';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Subtask id required' }, { status: 400 });
    }

    await prisma.subtask.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete subtask';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
