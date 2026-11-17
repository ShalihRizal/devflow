import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const milestones = await prisma.milestone.findMany({
      orderBy: { dueDate: 'asc' },
      include: { project: true },
    });
    return NextResponse.json({ milestones });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to fetch milestones';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, description, startDate, dueDate, projectId } = body;

    if (!title || !projectId) {
      return NextResponse.json(
        { error: 'Milestone title and projectId are required' },
        { status: 400 }
      );
    }

    const milestone = await prisma.milestone.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        startDate: startDate ? new Date(startDate) : null,
        dueDate: dueDate ? new Date(dueDate) : null,
        projectId,
      },
    });

    return NextResponse.json({ milestone });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to create milestone';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, title, description, startDate, dueDate, status } = body;

    if (!id) {
      return NextResponse.json({ error: 'Milestone id required' }, { status: 400 });
    }

    const milestone = await prisma.milestone.update({
      where: { id },
      data: {
        ...(title !== undefined && { title: title.trim() }),
        ...(description !== undefined && { description }),
        ...(startDate !== undefined && {
          startDate: startDate ? new Date(startDate) : null,
        }),
        ...(dueDate !== undefined && {
          dueDate: dueDate ? new Date(dueDate) : null,
        }),
        ...(status !== undefined && { status }),
      },
    });

    return NextResponse.json({ milestone });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update milestone';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Milestone id required' }, { status: 400 });
    }

    await prisma.milestone.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete milestone';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
