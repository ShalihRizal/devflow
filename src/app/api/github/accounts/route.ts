import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { maskToken, verifyGitHubAccountToken } from '@/lib/github-sync';

export async function GET() {
  try {
    const accounts = await prisma.gitHubAccount.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        _count: {
          select: { projects: true },
        },
      },
    });

    const formatted = accounts.map((acc) => ({
      id: acc.id,
      label: acc.label,
      username: acc.username,
      tokenMasked: maskToken(acc.token),
      avatarUrl: acc.avatarUrl,
      lastSyncAt: acc.lastSyncAt ? acc.lastSyncAt.toISOString() : null,
      projectCount: acc._count.projects,
    }));

    return NextResponse.json({ accounts: formatted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load accounts';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { label, username, token } = body;

    if (!label || !token) {
      return NextResponse.json(
        { error: 'Account label and Personal Access Token (PAT) are required.' },
        { status: 400 }
      );
    }

    const verification = await verifyGitHubAccountToken(token.trim());
    const resolvedUsername =
      verification.username || (username ? username.trim() : 'github-user');
    const resolvedAvatar =
      verification.avatarUrl ||
      `https://avatars.githubusercontent.com/u/9919?v=4`;

    const created = await prisma.gitHubAccount.create({
      data: {
        label: label.trim(),
        username: resolvedUsername,
        token: token.trim(),
        avatarUrl: resolvedAvatar,
      },
    });

    return NextResponse.json({
      account: {
        id: created.id,
        label: created.label,
        username: created.username,
        tokenMasked: maskToken(created.token),
        avatarUrl: created.avatarUrl,
        lastSyncAt: null,
        projectCount: 0,
      },
      verifiedLive: verification.valid && !verification.isDemo,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to create account';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Account id is required' }, { status: 400 });
    }

    await prisma.gitHubAccount.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to delete account';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
