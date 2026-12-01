import { prisma } from './prisma';
import { syncProjectWithGitHub } from './github-sync';

const DEFAULT_SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const MIN_SYNC_INTERVAL_MS = 60 * 1000; // 1 minute floor
const BOOT_SYNC_DELAY_MS = 15 * 1000;

interface SchedulerState {
  started: boolean;
  syncInProgress: boolean;
  lastAutoSyncAt: string | null;
  lastReportsCount: number;
  lastError: string | null;
  intervalTimer?: ReturnType<typeof setInterval>;
  bootTimer?: ReturnType<typeof setTimeout>;
}

const globalForScheduler = globalThis as unknown as {
  __devflowGitHubScheduler?: SchedulerState;
};

function getState(): SchedulerState {
  if (!globalForScheduler.__devflowGitHubScheduler) {
    globalForScheduler.__devflowGitHubScheduler = {
      started: false,
      syncInProgress: false,
      lastAutoSyncAt: null,
      lastReportsCount: 0,
      lastError: null,
    };
  }
  return globalForScheduler.__devflowGitHubScheduler;
}

export function getAutoSyncConfig() {
  const rawEnabled = (process.env.GITHUB_AUTO_SYNC ?? 'true')
    .trim()
    .toLowerCase();
  const enabled = rawEnabled !== 'false' && rawEnabled !== '0' && rawEnabled !== 'off';

  const parsedMs = Number(process.env.GITHUB_SYNC_INTERVAL_MS);
  const intervalMs =
    Number.isFinite(parsedMs) && parsedMs >= MIN_SYNC_INTERVAL_MS
      ? Math.round(parsedMs)
      : DEFAULT_SYNC_INTERVAL_MS;

  return { enabled, intervalMs };
}

export function getGitHubSchedulerStatus() {
  const state = getState();
  const { enabled, intervalMs } = getAutoSyncConfig();
  return {
    enabled,
    intervalMs,
    started: state.started,
    syncInProgress: state.syncInProgress,
    lastAutoSyncAt: state.lastAutoSyncAt,
    lastReportsCount: state.lastReportsCount,
    lastError: state.lastError,
  };
}

export function isSyncInProgress() {
  return getState().syncInProgress;
}

export function setSyncInProgress(active: boolean) {
  getState().syncInProgress = active;
}

export async function runScheduledGitHubSync(): Promise<void> {
  const state = getState();
  if (state.syncInProgress) return;

  state.syncInProgress = true;
  state.lastError = null;
  let syncedCount = 0;

  try {
    const projects = await prisma.project.findMany({
      where: {
        githubRepo: { not: null },
        githubAccountId: { not: null },
      },
      include: {
        githubAccount: {
          select: { token: true },
        },
      },
    });

    const liveProjects = projects.filter(
      (p) =>
        p.githubRepo?.includes('/') &&
        p.githubAccount?.token &&
        !p.githubAccount.token.startsWith('ghp_demo_')
    );

    if (liveProjects.length === 0) {
      return;
    }

    for (const proj of liveProjects) {
      try {
        await syncProjectWithGitHub(proj.id);
        syncedCount++;
      } catch (err: unknown) {
        state.lastError =
          err instanceof Error ? err.message : 'Scheduled GitHub sync error';
      }
    }

    state.lastAutoSyncAt = new Date().toISOString();
    state.lastReportsCount = syncedCount;
  } catch (err: unknown) {
    state.lastError =
      err instanceof Error ? err.message : 'Scheduled GitHub sync error';
  } finally {
    state.syncInProgress = false;
  }
}

export function startGitHubAutoSync() {
  const state = getState();
  const { enabled, intervalMs } = getAutoSyncConfig();
  if (!enabled || state.started) return;

  state.started = true;

  state.bootTimer = setTimeout(() => {
    void runScheduledGitHubSync();
  }, BOOT_SYNC_DELAY_MS);
  state.bootTimer.unref?.();

  state.intervalTimer = setInterval(() => {
    void runScheduledGitHubSync();
  }, intervalMs);
  state.intervalTimer.unref?.();

  console.log(
    `[DevFlow] Periodic GitHub sync enabled on server (every ${Math.round(
      intervalMs / 1000
    )}s).`
  );
}
