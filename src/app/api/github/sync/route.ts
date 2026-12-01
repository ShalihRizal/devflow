import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { pushTaskToGitHubIssue, syncProjectWithGitHub } from '@/lib/github-sync';
import {
  getGitHubSchedulerStatus,
  isSyncInProgress,
  setSyncInProgress,
} from '@/lib/github-scheduler';

export async function GET() {
  return NextResponse.json({ scheduler: getGitHubSchedulerStatus() });
}

export async function POST(req: NextRequest) {
  let acquiredLock = false;
  try {
    const body = await req.json();
    const { action, projectId, taskId } = body;

    if (action === 'PUSH_TASK' && taskId) {
      const result = await pushTaskToGitHubIssue(taskId);
      return NextResponse.json({ ok: true, result });
    }

    if (isSyncInProgress()) {
      return NextResponse.json(
        { error: 'GitHub sync is already in progress. Please wait a moment.' },
        { status: 409 }
      );
    }

    setSyncInProgress(true);
    acquiredLock = true;

    if (projectId) {
      const report = await syncProjectWithGitHub(projectId);
      return NextResponse.json({ ok: true, reports: [report] });
    }

    // Sync all projects that have a GitHub repo configured
    const projects = await prisma.project.findMany({
      where: {
        githubRepo: { not: null },
      },
    });

    const reports = [];
    for (const proj of projects) {
      try {
        const rep = await syncProjectWithGitHub(proj.id);
        reports.push(rep);
      } catch (err: unknown) {
        reports.push({
          projectId: proj.id,
          projectName: proj.name,
          repo: proj.githubRepo,
          accountLabel: null,
          imported: 0,
          updated: 0,
          pushed: 0,
          mode: 'SIMULATED_LAN',
          message: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }

    return NextResponse.json({ ok: true, reports });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'GitHub sync failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  } finally {
    if (acquiredLock) {
      setSyncInProgress(false);
    }
  }
}
