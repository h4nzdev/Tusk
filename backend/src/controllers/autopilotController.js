import crypto from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptSecret, encryptSecret } from '../utils/secret.js';
import { parseRepoSlug } from './githubController.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { AutopilotRun } from '../models/AutopilotRun.js';
import { emitToProject } from '../utils/socket.js';
import {
  fetchLatestGithubPush,
  runAutopilotForProject,
  runWatchdogsForProject,
  runWeeklyDigestForProject,
  verifyGithubSignature,
} from '../services/autopilotService.js';
import { dispatchWorkflowTrigger } from '../services/workflowEngine.js';

const GITHUB_API = 'https://api.github.com';

function isLocalUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(String(url || ''));
}

function getWebhookUrl(req = null) {
  const envBase = (
    process.env.PUBLIC_API_URL ||
    (process.env.GITHUB_CALLBACK_URL ? process.env.GITHUB_CALLBACK_URL.replace(/\/api\/github\/callback\/?$/i, '') : '')
  ).replace(/\/+$/, '');

  if (envBase && !isLocalUrl(envBase)) {
    return `${envBase}/api/autopilot/webhook/github`;
  }

  const reqHost = req?.get?.('x-forwarded-host') || req?.get?.('host') || '';
  if (reqHost) {
    const rawProto = String(req.headers?.['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const reqBase = `${rawProto}://${reqHost}`.replace(/\/+$/, '');
    if (!isLocalUrl(reqBase)) return `${reqBase}/api/autopilot/webhook/github`;
  }

  const fallback = envBase || `http://localhost:${process.env.PORT || 5000}`;
  return `${fallback}/api/autopilot/webhook/github`;
}

async function getAccessibleProject(projectId, userId, includeSecret = false) {
  const query = Project.findById(projectId);
  if (includeSecret) query.select('+autopilot.webhookSecret');
  const project = await query;
  const uid = userId.toString();
  const allowed =
    project &&
    (project.owner.toString() === uid ||
      (Array.isArray(project.collaborators) && project.collaborators.some((c) => c.toString() === uid)));
  if (!allowed) throw new AppError('Project not found.', 404);
  return project;
}

function serializeAutopilot(project, decryptedSecret = '', req = null) {
  const ap = project.autopilot || {};
  const webhookUrl = getWebhookUrl(req);
  return {
    enabled: Boolean(ap.enabled),
    branch: ap.branch || '',
    autoCompleteTasks: ap.autoCompleteTasks !== false,
    autoCompleteMilestones: ap.autoCompleteMilestones !== false,
    clientUpdateMode: ap.clientUpdateMode || 'draft',
    webhookId: ap.webhookId || null,
    lastRunAt: ap.lastRunAt || null,
    lastCommitSha: ap.lastCommitSha || '',
    weeklyDigestEnabled: Boolean(ap.weeklyDigestEnabled),
    weeklyDigestDay: Number.isInteger(ap.weeklyDigestDay) ? ap.weeklyDigestDay : 5,
    weeklyDigestMode: ap.weeklyDigestMode || 'draft',
    lastDigestWeekKey: ap.lastDigestWeekKey || '',
    overdueAlertsEnabled: ap.overdueAlertsEnabled !== false,
    staleUpdateDays: Number.isFinite(Number(ap.staleUpdateDays)) ? Number(ap.staleUpdateDays) : 7,
    repoSlug: parseRepoSlug(project.repoUrl),
    webhookUrl,
    webhookSecret: decryptedSecret,
    isLocalWebhookUrl: isLocalUrl(webhookUrl),
  };
}

export const getAutopilot = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id, true);
  const secret = decryptSecret(project.autopilot?.webhookSecret);
  const runs = await AutopilotRun.find({ project: project._id }).sort({ createdAt: -1 }).limit(20);
  res.json({ autopilot: serializeAutopilot(project, secret, req), runs });
});

export const updateAutopilot = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id, true);
  const current = project.autopilot?.toObject ? project.autopilot.toObject() : { ...(project.autopilot || {}) };

  let secret = decryptSecret(current.webhookSecret);
  if (!secret) {
    secret = crypto.randomBytes(24).toString('hex');
    current.webhookSecret = encryptSecret(secret);
  }

  if (req.body.enabled !== undefined) current.enabled = Boolean(req.body.enabled);
  if (req.body.branch !== undefined) current.branch = String(req.body.branch || '').trim().slice(0, 80);
  if (req.body.autoCompleteTasks !== undefined) current.autoCompleteTasks = Boolean(req.body.autoCompleteTasks);
  if (req.body.autoCompleteMilestones !== undefined) {
    current.autoCompleteMilestones = Boolean(req.body.autoCompleteMilestones);
  }
  if (['off', 'draft', 'publish'].includes(req.body.clientUpdateMode)) {
    current.clientUpdateMode = req.body.clientUpdateMode;
  }
  if (req.body.weeklyDigestEnabled !== undefined) {
    current.weeklyDigestEnabled = Boolean(req.body.weeklyDigestEnabled);
  }
  if (req.body.weeklyDigestDay !== undefined) {
    const day = Number(req.body.weeklyDigestDay);
    if (Number.isInteger(day) && day >= 0 && day <= 6) current.weeklyDigestDay = day;
  }
  if (['draft', 'publish'].includes(req.body.weeklyDigestMode)) {
    current.weeklyDigestMode = req.body.weeklyDigestMode;
  }
  if (req.body.overdueAlertsEnabled !== undefined) {
    current.overdueAlertsEnabled = Boolean(req.body.overdueAlertsEnabled);
  }
  if (req.body.staleUpdateDays !== undefined) {
    const days = Number(req.body.staleUpdateDays);
    if (Number.isFinite(days) && days >= 0 && days <= 30) current.staleUpdateDays = Math.round(days);
  }

  project.autopilot = current;
  await project.save();

  const clean = project.toObject();
  delete clean.sharePasscode;
  if (clean.autopilot) delete clean.autopilot.webhookSecret;
  emitToProject(project._id, 'project:updated', { project: clean });

  res.json({ autopilot: serializeAutopilot(project, secret, req) });
});

export const registerGithubWebhook = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id, true);
  const slug = parseRepoSlug(project.repoUrl);
  if (!slug) {
    throw new AppError('Link a GitHub repository to this project first.', 400);
  }

  const webhookUrl = getWebhookUrl(req);
  if (isLocalUrl(webhookUrl)) {
    throw new AppError(
      'On localhost, GitHub cannot reach your computer directly — just turn Autopilot ON (Tusk auto-checks GitHub every 60s) or click "Run on latest push now". Webhooks activate once deployed on HTTPS.',
      400,
    );
  }

  const user = await User.findById(req.user._id).select('+githubAccessToken');
  const token = decryptSecret(user?.githubAccessToken);
  if (!token) {
    throw new AppError('Connect your GitHub account first so Tusk can register the webhook automatically.', 400);
  }

  const current = project.autopilot?.toObject ? project.autopilot.toObject() : { ...(project.autopilot || {}) };
  let secret = decryptSecret(current.webhookSecret);
  if (!secret) {
    secret = crypto.randomBytes(24).toString('hex');
    current.webhookSecret = encryptSecret(secret);
  }

  const ghRes = await fetch(`${GITHUB_API}/repos/${slug}/hooks`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'Tusk-App',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({
      name: 'web',
      active: true,
      events: ['push', 'pull_request'],
      config: {
        url: webhookUrl,
        content_type: 'json',
        secret,
        insecure_ssl: '0',
      },
    }),
  });

  const ghData = await ghRes.json().catch(() => null);
  if (!ghRes.ok) {
    const alreadyExists = ghRes.status === 422 && /already exists/i.test(JSON.stringify(ghData || ''));
    if (!alreadyExists) {
      throw new AppError(
        ghData?.message || `GitHub rejected webhook setup (${ghRes.status}). Make sure you have admin access to ${slug}.`,
        502,
      );
    }
  }

  current.enabled = true;
  if (ghData?.id) current.webhookId = Number(ghData.id);
  project.autopilot = current;
  await project.save();

  res.json({
    autopilot: serializeAutopilot(project, secret, req),
    message: `GitHub webhook connected on ${slug}.`,
  });
});

export const runNow = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id);
  const slug = parseRepoSlug(project.repoUrl);
  if (!slug) {
    throw new AppError('Link a GitHub repository to this project before running Autopilot.', 400);
  }

  const user = await User.findById(req.user._id).select('+githubAccessToken');
  const token = decryptSecret(user?.githubAccessToken);

  let pushData;
  try {
    pushData = await fetchLatestGithubPush({
      slug,
      token,
      branch: project.autopilot?.branch || '',
    });
  } catch (err) {
    const status = err.status === 401 || err.status === 404 ? err.status : 502;
    throw new AppError(err.message, status);
  }

  const run = await runAutopilotForProject({
    project,
    trigger: 'manual',
    event: 'push',
    repo: slug,
    branch: pushData.branch,
    commits: pushData.commits,
    changedFiles: pushData.changedFiles,
    author: pushData.commits[0]?.author || req.user.name || 'developer',
  });

  res.status(201).json({ run });
});

export const runDigestNow = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id);
  const run = await runWeeklyDigestForProject({ project, trigger: 'manual' });
  res.status(201).json({ run });
});

export const runWatchdogsNow = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id);
  const result = await runWatchdogsForProject({ project, trigger: 'manual' });
  const runs = [result.overdueRun, result.staleRun].filter(Boolean);
  const summary = runs.length
    ? runs.map((r) => r.summary).join(' ')
    : 'All clear — no overdue tasks and client updates are up to date.';
  res.json({ runs, summary, overdueCount: result.overdueCount, staleDaysSince: result.staleDaysSince });
});

export const githubWebhook = asyncHandler(async (req, res) => {
  const event = String(req.headers['x-github-event'] || '').trim().toLowerCase();
  if (event === 'ping') {
    return res.json({ ok: true, pong: true });
  }

  if (event !== 'push' && event !== 'pull_request') {
    return res.json({ ok: true, ignored: event || 'unknown' });
  }

  const payload = req.body || {};
  if (event === 'pull_request' && !(payload.action === 'closed' && payload.pull_request?.merged)) {
    return res.json({ ok: true, ignored: 'pr_not_merged' });
  }

  const slug = parseRepoSlug(payload.repository?.full_name || payload.repository?.html_url);
  if (!slug) {
    return res.json({ ok: true, ignored: 'missing_repo' });
  }

  const candidates = await Project.find({ 'autopilot.enabled': true, repoUrl: { $ne: '' } }).select(
    '+autopilot.webhookSecret',
  );
  const matching = candidates.filter((p) => parseRepoSlug(p.repoUrl).toLowerCase() === slug.toLowerCase());
  if (!matching.length) {
    return res.json({ ok: true, processed: 0 });
  }

  const sig = req.headers['x-hub-signature-256'];
  const verifiedProjects = matching.filter((p) => {
    const secret = decryptSecret(p.autopilot?.webhookSecret) || process.env.GITHUB_WEBHOOK_SECRET || '';
    return verifyGithubSignature(req.rawBody, sig, secret);
  });

  if (!verifiedProjects.length) {
    throw new AppError('Invalid GitHub webhook signature.', 401);
  }

  let branch = '';
  let commits = [];
  let changedFiles = [];
  let author = '';

  if (event === 'push') {
    branch = String(payload.ref || '').replace(/^refs\/heads\//, '');
    author = payload.pusher?.name || payload.sender?.login || 'developer';
    const rawCommits = Array.isArray(payload.commits) ? [...payload.commits].reverse() : [];
    commits = rawCommits.map((c) => ({
      sha: String(c.id || '').slice(0, 7),
      message: String(c.message || '').split('\n')[0],
      author: c.author?.username || c.author?.name || author,
    }));
    const fileSet = new Set();
    for (const c of rawCommits) {
      for (const f of [...(c.added || []), ...(c.modified || []), ...(c.removed || [])]) {
        fileSet.add(String(f));
      }
    }
    changedFiles = [...fileSet].slice(0, 30);
  } else {
    const pr = payload.pull_request || {};
    branch = pr.base?.ref || 'main';
    author = pr.user?.login || payload.sender?.login || 'developer';
    commits = [
      {
        sha: String(pr.merge_commit_sha || '').slice(0, 7),
        message: `PR #${pr.number}: ${pr.title || 'Merged pull request'}`,
        author,
      },
    ];
  }

  const runs = [];
  for (const project of verifiedProjects) {
    try {
      const run = await runAutopilotForProject({
        project,
        trigger: 'webhook',
        event,
        repo: slug,
        branch,
        commits,
        changedFiles,
        author,
      });
      runs.push(run._id.toString());
      void dispatchWorkflowTrigger({
        triggerType: event === 'pull_request' ? 'pr_merged' : 'github_push',
        project,
        payload: { repo: slug, branch, commits, changedFiles, author },
      });
    } catch (err) {
      await AutopilotRun.create({
        project: project._id,
        trigger: 'webhook',
        event,
        repo: slug,
        branch,
        commitSha: commits[0]?.sha || '',
        commitMessage: commits[0]?.message || '',
        author,
        status: 'failed',
        summary: 'Autopilot failed to process this push.',
        error: err.message,
      }).catch(() => {});
    }
  }

  res.json({ ok: true, processed: runs.length, runs });
});
