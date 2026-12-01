import { Octokit } from '@octokit/rest';
import { prisma } from './prisma';

export function maskToken(token: string): string {
  if (!token || token.length < 10) return '••••••••';
  return `${token.slice(0, 7)}••••••••${token.slice(-4)}`;
}

export async function verifyGitHubAccountToken(token: string): Promise<{
  valid: boolean;
  username?: string;
  avatarUrl?: string;
  isDemo?: boolean;
  error?: string;
}> {
  if (token.startsWith('ghp_demo_')) {
    return {
      valid: true,
      isDemo: true,
      avatarUrl: 'https://avatars.githubusercontent.com/u/9919?v=4',
    };
  }

  try {
    const octokit = new Octokit({ auth: token });
    const { data } = await octokit.rest.users.getAuthenticated();
    return {
      valid: true,
      username: data.login,
      avatarUrl: data.avatar_url,
      isDemo: false,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid GitHub token';
    return { valid: false, error: message };
  }
}

export async function syncProjectWithGitHub(projectId: string): Promise<{
  projectId: string;
  projectName: string;
  repo: string | null;
  accountLabel: string | null;
  imported: number;
  updated: number;
  pushed: number;
  mode: 'LIVE_API' | 'SIMULATED_LAN';
  message: string;
}> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      githubAccount: true,
      tasks: true,
    },
  });

  if (!project) {
    throw new Error('Project not found');
  }

  if (!project.githubRepo || !project.githubRepo.includes('/')) {
    return {
      projectId: project.id,
      projectName: project.name,
      repo: project.githubRepo,
      accountLabel: project.githubAccount?.label ?? null,
      imported: 0,
      updated: 0,
      pushed: 0,
      mode: 'SIMULATED_LAN',
      message: 'No GitHub repository slug (owner/repo) linked to this project.',
    };
  }

  const [owner, repo] = project.githubRepo.split('/').map((s) => s.trim());
  const token = project.githubAccount?.token;
  const isDemoToken = !token || token.startsWith('ghp_demo_');

  let imported = 0;
  let updated = 0;
  let pushed = 0;
  let pushWarningCount = 0;

  if (!isDemoToken && token) {
    try {
      const octokit = new Octokit({ auth: token });
      const { data: issues } = await octokit.rest.issues.listForRepo({
        owner,
        repo,
        state: 'all',
        per_page: 50,
      });

      for (const ghIssue of issues) {
        // Skip pure pull requests if they don't correspond to issue tracking, or link PR URL
        const isPR = Boolean(ghIssue.pull_request);
        const existingTask = project.tasks.find(
          (t) => t.githubIssueNumber === ghIssue.number
        );

        const labels = ghIssue.labels
          .map((l) => (typeof l === 'string' ? l : l.name || ''))
          .filter(Boolean);

        const isBug = labels.some((l) => l.toLowerCase().includes('bug'));
        const isFeature = labels.some(
          (l) =>
            l.toLowerCase().includes('enhancement') ||
            l.toLowerCase().includes('feature')
        );

        if (existingTask) {
          const localUpdatedMs = existingTask.updatedAt.getTime();
          const remoteUpdatedMs = ghIssue.updated_at
            ? new Date(ghIssue.updated_at).getTime()
            : 0;

          let nextStatus = existingTask.status;

          if (localUpdatedMs >= remoteUpdatedMs) {
            // DevFlow change is newer or equal: keep local workflow status and push Done <-> Closed state
            if (!isPR) {
              if (existingTask.status === 'DONE' && ghIssue.state === 'open') {
                try {
                  await octokit.rest.issues.update({
                    owner,
                    repo,
                    issue_number: ghIssue.number,
                    state: 'closed',
                  });
                  pushed++;
                } catch {
                  pushWarningCount++;
                }
              } else if (
                existingTask.status !== 'DONE' &&
                ghIssue.state === 'closed'
              ) {
                try {
                  await octokit.rest.issues.update({
                    owner,
                    repo,
                    issue_number: ghIssue.number,
                    state: 'open',
                  });
                  pushed++;
                } catch {
                  pushWarningCount++;
                }
              }
            }
          } else {
            // GitHub issue was updated more recently than the local task
            nextStatus =
              ghIssue.state === 'closed'
                ? 'DONE'
                : existingTask.status === 'DONE'
                ? 'IN_PROGRESS'
                : existingTask.status;
          }

          await prisma.task.update({
            where: { id: existingTask.id },
            data: {
              title: ghIssue.title,
              description: ghIssue.body ?? existingTask.description,
              status: nextStatus,
              labelsJson: JSON.stringify(labels),
              githubIssueUrl: ghIssue.html_url,
              githubPrUrl: isPR ? ghIssue.html_url : existingTask.githubPrUrl,
              githubSyncStatus: 'SYNCED',
            },
          });
          updated++;
        } else if (!isPR) {
          await prisma.task.create({
            data: {
              title: ghIssue.title,
              description: ghIssue.body ?? '',
              status: ghIssue.state === 'closed' ? 'DONE' : 'TODO',
              priority: isBug ? 'HIGH' : 'MEDIUM',
              type: isBug ? 'BUG' : isFeature ? 'FEATURE' : 'TASK',
              order: (project.tasks.length + imported + 1) * 1000,
              assignee: ghIssue.assignee?.login ?? null,
              labelsJson: JSON.stringify(labels),
              githubIssueNumber: ghIssue.number,
              githubIssueUrl: ghIssue.html_url,
              githubSyncStatus: 'SYNCED',
              projectId: project.id,
            },
          });
          imported++;
        }
      }

      // Now update project and account sync timestamps
      const now = new Date();
      await prisma.project.update({
        where: { id: project.id },
        data: { lastSyncedAt: now },
      });
      if (project.githubAccountId) {
        await prisma.gitHubAccount.update({
          where: { id: project.githubAccountId },
          data: { lastSyncAt: now },
        });
      }

      return {
        projectId: project.id,
        projectName: project.name,
        repo: project.githubRepo,
        accountLabel: project.githubAccount?.label ?? null,
        imported,
        updated,
        pushed,
        mode: 'LIVE_API',
        message: `Synced with GitHub (${owner}/${repo}) via ${project.githubAccount?.label}: ${imported} imported, ${updated} updated, ${pushed} pushed${
          pushWarningCount > 0
            ? ` (${pushWarningCount} issue state update failed — check write access)`
            : ''
        }.`,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'GitHub API error';
      throw new Error(`GitHub sync failed for ${owner}/${repo}: ${msg}`);
    }
  }

  // Demo / Local LAN simulation mode when using seeded demo token
  for (const task of project.tasks) {
    if (task.githubSyncStatus !== 'SYNCED') {
      const nextIssueNum =
        Math.max(100, ...project.tasks.map((t) => t.githubIssueNumber ?? 100)) +
        pushed +
        1;
      await prisma.task.update({
        where: { id: task.id },
        data: {
          githubIssueNumber: task.githubIssueNumber ?? nextIssueNum,
          githubIssueUrl:
            task.githubIssueUrl ??
            `https://github.com/${owner}/${repo}/issues/${
              task.githubIssueNumber ?? nextIssueNum
            }`,
          githubSyncStatus: 'SYNCED',
        },
      });
      pushed++;
    } else {
      updated++;
    }
  }

  const now = new Date();
  await prisma.project.update({
    where: { id: project.id },
    data: { lastSyncedAt: now },
  });
  if (project.githubAccountId) {
    await prisma.gitHubAccount.update({
      where: { id: project.githubAccountId },
      data: { lastSyncAt: now },
    });
  }

  return {
    projectId: project.id,
    projectName: project.name,
    repo: project.githubRepo,
    accountLabel: project.githubAccount?.label ?? 'Demo Account',
    imported,
    updated,
    pushed,
    mode: 'SIMULATED_LAN',
    message: `Synced ${owner}/${repo} via ${
      project.githubAccount?.label ?? 'Account'
    }: ${pushed} local tasks linked to GitHub issues, ${updated} verified.`,
  };
}

export async function pushTaskToGitHubIssue(taskId: string): Promise<{
  githubIssueNumber: number;
  githubIssueUrl: string;
  githubSyncStatus: string;
}> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: {
        include: { githubAccount: true, tasks: true },
      },
    },
  });

  if (!task || !task.project) {
    throw new Error('Task or project not found');
  }

  // Idempotent guard: never create a duplicate GitHub issue if already linked
  if (task.githubIssueNumber && task.githubIssueUrl) {
    return {
      githubIssueNumber: task.githubIssueNumber,
      githubIssueUrl: task.githubIssueUrl,
      githubSyncStatus: task.githubSyncStatus || 'SYNCED',
    };
  }

  const repoSlug = task.project.githubRepo || 'local-org/default-repo';
  const [owner, repo] = repoSlug.split('/').map((s) => s.trim());
  const token = task.project.githubAccount?.token;
  const isDemo = !token || token.startsWith('ghp_demo_');

  if (!isDemo && token && task.project.githubRepo?.includes('/')) {
    const octokit = new Octokit({ auth: token });
    const labels: string[] = JSON.parse(task.labelsJson || '[]');
    if (task.type === 'BUG' && !labels.includes('bug')) labels.push('bug');
    if (task.type === 'FEATURE' && !labels.includes('enhancement'))
      labels.push('enhancement');

    const { data: created } = await octokit.rest.issues.create({
      owner,
      repo,
      title: task.title,
      body: task.description || 'Created from DevFlow Command Center',
      labels,
    });

    await prisma.task.update({
      where: { id: task.id },
      data: {
        githubIssueNumber: created.number,
        githubIssueUrl: created.html_url,
        githubSyncStatus: 'SYNCED',
      },
    });

    return {
      githubIssueNumber: created.number,
      githubIssueUrl: created.html_url,
      githubSyncStatus: 'SYNCED',
    };
  }

  // Simulated issue creation for demo tokens
  const maxIssue = Math.max(
    150,
    ...task.project.tasks.map((t) => t.githubIssueNumber ?? 150)
  );
  const issueNum = task.githubIssueNumber ?? maxIssue + 1;
  const issueUrl = `https://github.com/${owner}/${repo}/issues/${issueNum}`;

  await prisma.task.update({
    where: { id: task.id },
    data: {
      githubIssueNumber: issueNum,
      githubIssueUrl: issueUrl,
      githubSyncStatus: 'SYNCED',
    },
  });

  return {
    githubIssueNumber: issueNum,
    githubIssueUrl: issueUrl,
    githubSyncStatus: 'SYNCED',
  };
}
