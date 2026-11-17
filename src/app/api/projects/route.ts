import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const projects = await prisma.project.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        githubAccount: {
          select: {
            id: true,
            label: true,
            username: true,
            avatarUrl: true,
          },
        },
        client: true,
        milestones: {
          orderBy: { dueDate: 'asc' },
        },
      },
    });

    return NextResponse.json({ projects });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load projects';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      name,
      description,
      color,
      githubRepo,
      githubAccountId,
      clientId,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Project name is required' },
        { status: 400 }
      );
    }

    const project = await prisma.project.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        color: color || '#6366f1',
        githubRepo: githubRepo?.trim() || null,
        githubAccountId: githubAccountId || null,
        clientId: clientId || null,
      },
      include: {
        githubAccount: {
          select: { id: true, label: true, username: true, avatarUrl: true },
        },
        client: true,
        milestones: true,
      },
    });

    return NextResponse.json({ project });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to create project';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      id,
      name,
      description,
      color,
      githubRepo,
      githubAccountId,
      clientId,
    } = body;

    if (!id) {
      return NextResponse.json({ error: 'Project id required' }, { status: 400 });
    }

    const project = await prisma.project.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(description !== undefined && { description: description || null }),
        ...(color !== undefined && { color }),
        ...(githubRepo !== undefined && { githubRepo: githubRepo?.trim() || null }),
        ...(githubAccountId !== undefined && {
          githubAccountId: githubAccountId || null,
        }),
        ...(clientId !== undefined && { clientId: clientId || null }),
      },
      include: {
        githubAccount: {
          select: { id: true, label: true, username: true, avatarUrl: true },
        },
        client: true,
        milestones: true,
      },
    });

    return NextResponse.json({ project });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to update project';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Project id required' }, { status: 400 });
    }

    await prisma.project.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete project';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
