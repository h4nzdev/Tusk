import crypto from 'node:crypto';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptSecret, encryptSecret } from '../utils/secret.js';
import { parseRepoSlug } from './githubController.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { AutopilotRun } from '../models/AutopilotRun.js';
import { emitToProject } from '../utils/socket.js';
import { runAutopilotForProject, verifyGithubSignature } from '../services/autopilotService.js';

const GITHUB_API = 'https://api.github.com';

function getWebhookUrl() {
  const base = (
    process.env.PUBLIC_API_URL ||
    (process.env.GITHUB_CALLBACK_URL ? process.env.GITHUB_CALLBACK_URL.replace(/\/api\/github\/callback\/?$/i, '') : '') ||
    `http://localhost:${process.env.PORT || 5000}`
  ).replace(/\/+$/, '');
  return `${base}/api/autopilot/webhook/github`;
}

function isLocalUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(String(url || ''));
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

function serializeAutopilot(project, decryptedSecret = '') {
  const ap = project.autopilot || {};
  const webhookUrl = getWebhookUrl();
  return {
    enabled: Boolean(ap.enabled),
    branch: ap.branch || '',
    autoCompleteTasks: ap.autoCompleteTasks !== false,
    autoCompleteMilestones: ap.autoCompleteMilestones !== false,
    clientUpdateMode: ap.clientUpdateMode || 'draft',
    webhookId: ap.webhookId || null,
    lastRunAt: ap.lastRunAt || null,
    lastCommitSha: ap.lastCommitSha || '',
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
  res.json({ autopilot: serializeAutopilot(project, secret), runs });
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

  project.autopilot = current;
  await project.save();

  const clean = project.toObject();
  delete clean.sharePasscode;
  if (clean.autopilot) delete clean.autopilot.webhookSecret;
  emitToProject(project._id, 'project:updated', { project: clean });

  res.json({ autopilot: serializeAutopilot(project, secret) });
});

export const registerGithubWebhook = asyncHandler(async (req, res) => {
  const project = await getAccessibleProject(req.params.projectId, req.user._id, true);
  const slug = parseRepoSlug(project.repoUrl);
  if (!slug) {
    throw new AppError('Link a GitHub repository to this project first.', 400);
  }

  const webhookUrl = getWebhookUrl();
  if (isLocalUrl(webhookUrl)) {
    throw new AppError(
      'GitHub webhooks require a public HTTPS URL. Set PUBLIC_API_URL in backend/.env for live push webhooks, or click "Run on latest push now" to test locally.',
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
    autopilot: serializeAutopilot(project, secret),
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
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Tusk-App',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const targetBranch = String(project.autopilot?.branch || '').trim();
  const branchParam = targetBranch ? `&sha=${encodeURIComponent(targetBranch)}` : '';
  const commitsRes = await fetch(`${GITHUB_API}/repos/${slug}/commits?per_page=5${branchParam}`, { headers });
  const commitsRaw = await commitsRes.json().catch(() => null);
  if (!commitsRes.ok || !Array.isArray(commitsRaw) || commitsRaw.length === 0) {
    throw new AppError(
      commitsRaw?.message || `Could not read commits from ${slug}. Check repo access or branch name.`,
      commitsRes.status === 404 ? 404 : 502,
    );
  }

  const commits = commitsRaw.map((c) => ({
    sha: String(c.sha || '').slice(0, 7),
    fullSha: String(c.sha || ''),
    message: String(c.commit?.message || '').split('\n')[0],
    author: c.author?.login || c.commit?.author?.name || 'developer',
  }));

  let changedFiles = [];
  if (commits[0]?.fullSha) {
    try {
      const detailRes = await fetch(
        `${GITHUB_API}/repos/${slug}/commits/${encodeURIComponent(commits[0].fullSha)}`,
        { headers },
      );
      if (detailRes.ok) {
        const detail = await detailRes.json().catch(() => null);
        changedFiles = (Array.isArray(detail?.files) ? detail.files : [])
          .map((f) => String(f.filename || ''))
          .filter(Boolean)
          .slice(0, 25);
      }
    } catch {
      changedFiles = [];
    }
  }

  const run = await runAutopilotForProject({
    project,
    trigger: 'manual',
    event: 'push',
    repo: slug,
    branch: targetBranch || 'default',
    commits,
    changedFiles,
    author: commits[0]?.author || req.user.name || 'developer',
  });

  res.status(201).json({ run });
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
