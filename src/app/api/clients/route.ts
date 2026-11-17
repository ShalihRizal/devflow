import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

function buildAccessKeySlug(seedText: string): string {
  const base = seedText
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);
  return `${base || 'dept'}-lan-${Math.random().toString(36).slice(2, 7)}`;
}

const clientInclude = {
  projects: {
    select: { id: true, name: true, color: true, githubRepo: true },
  },
  _count: {
    select: { tickets: true },
  },
};

export async function GET() {
  try {
    const clients = await prisma.client.findMany({
      orderBy: { createdAt: 'asc' },
      include: clientInclude,
    });
    return NextResponse.json({ clients });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Failed to fetch departments';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, company, email, accessKey } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json(
        { error: 'Department contact name is required' },
        { status: 400 }
      );
    }

    const generatedKey =
      (typeof accessKey === 'string' && accessKey.trim()) ||
      buildAccessKeySlug(company || name);

    const existingKey = await prisma.client.findUnique({
      where: { accessKey: generatedKey },
      select: { id: true },
    });
    if (existingKey) {
      return NextResponse.json(
        { error: 'Portal access key already exists. Choose a unique key.' },
        { status: 409 }
      );
    }

    const client = await prisma.client.create({
      data: {
        name: name.trim(),
        company: typeof company === 'string' && company.trim() ? company.trim() : null,
        email: typeof email === 'string' && email.trim() ? email.trim() : null,
        accessKey: generatedKey,
      },
      include: clientInclude,
    });

    return NextResponse.json({ client });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Failed to create department';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, name, company, email, accessKey, regenerateKey } = body;

    if (!id || typeof id !== 'string') {
      return NextResponse.json(
        { error: 'Department id is required' },
        { status: 400 }
      );
    }

    const existing = await prisma.client.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: 'Department not found' },
        { status: 404 }
      );
    }

    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return NextResponse.json(
        { error: 'Department contact name cannot be empty' },
        { status: 400 }
      );
    }

    let nextKey: string | undefined;
    if (regenerateKey) {
      nextKey = buildAccessKeySlug(
        (typeof company === 'string' && company.trim()) ||
          existing.company ||
          (typeof name === 'string' && name.trim()) ||
          existing.name
      );
    } else if (typeof accessKey === 'string' && accessKey.trim()) {
      const cleaned = accessKey.trim().replace(/\s+/g, '-');
      if (cleaned !== existing.accessKey) {
        const collision = await prisma.client.findUnique({
          where: { accessKey: cleaned },
          select: { id: true },
        });
        if (collision && collision.id !== id) {
          return NextResponse.json(
            { error: 'Portal access key is already assigned to another department.' },
            { status: 409 }
          );
        }
        nextKey = cleaned;
      }
    }

    const client = await prisma.client.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(company !== undefined && {
          company:
            typeof company === 'string' && company.trim()
              ? company.trim()
              : null,
        }),
        ...(email !== undefined && {
          email:
            typeof email === 'string' && email.trim() ? email.trim() : null,
        }),
        ...(nextKey !== undefined && { accessKey: nextKey }),
      },
      include: clientInclude,
    });

    return NextResponse.json({ client });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Failed to update department';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json(
        { error: 'Department id required' },
        { status: 400 }
      );
    }

    const existing = await prisma.client.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: 'Department not found' },
        { status: 404 }
      );
    }

    await prisma.client.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const msg =
      error instanceof Error ? error.message : 'Failed to delete department';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
