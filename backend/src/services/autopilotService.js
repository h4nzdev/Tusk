import crypto from 'node:crypto';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { AutopilotRun } from '../models/AutopilotRun.js';
import { decryptSecret } from '../utils/secret.js';
import { parseRepoSlug } from '../controllers/githubController.js';
import { buildProjectUrl, notifyClientMilestone, notifyClientUpdate, notifyDevWatchdog } from '../utils/mailer.js';
import { emitToProject, notifyProjectTeam } from '../utils/socket.js';

const GITHUB_API = 'https://api.github.com';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'your', 'have',
  'add', 'fix', 'update', 'create', 'make', 'use', 'feat', 'chore', 'docs', 'refactor',
]);

function tokenize(str) {
  return String(str || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
}

export function verifyGithubSignature(rawBody, signatureHeader, secret) {
  if (!rawBody || !signatureHeader || !secret) return false;
  const sig = String(signatureHeader).trim();
  if (!sig.startsWith('sha256=')) return false;
  const expected = `sha256=${crypto.createHmac('sha256', String(secret)).update(String(rawBody), 'utf8').digest('hex')}`;
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function matchTasksDeterministic(openTasks, commits = [], changedFiles = []) {
  const matches = [];
  const seen = new Set();
  const fileText = changedFiles.map((f) => String(f || '')).join(' ');

  for (const task of openTasks) {
    const taskId = String(task._id || task.id || '');
    if (!taskId || seen.has(taskId)) continue;
    const taskWords = new Set(tokenize(task.title));
    if (taskWords.size === 0) continue;

    for (const commit of commits.slice(0, 10)) {
      const msg = String(commit.message || '');
      const commitWords = new Set([...tokenize(msg), ...tokenize(fileText)]);
      const overlap = [...taskWords].filter((w) => commitWords.has(w));
      const threshold = taskWords.size <= 2 ? 1 : 2;
      if (overlap.length >= threshold) {
        seen.add(taskId);
        matches.push({
          taskId,
          title: task.title,
          reason: `Matched commit ${commit.sha || ''} (${overlap.slice(0, 3).join(', ')})`.trim(),
        });
        break;
      }
    }
    if (matches.length >= 6) break;
  }
  return matches;
}

async function resolveOwnerGroqKey(ownerId) {
  const owner = await User.findById(ownerId).select('+groqApiKey');
  if (!owner) return null;
  if (owner.aiModules?.commitChecks === false) return null;
  const ownKey = decryptSecret(owner.groqApiKey);
  if (ownKey) return ownKey;
  return process.env.GROQ_API_KEY || null;
}

async function analyzeWithGroq({ apiKey, project, openTasks, commits, changedFiles }) {
  const model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
  const taskLines = openTasks.slice(0, 30).map((t) => `- [id:${t._id}] ${t.title} (${t.status})`).join('\n');
  const commitLines = commits.slice(0, 10).map((c) => `- (${c.sha}) by ${c.author}: ${c.message}`).join('\n');
  const fileLines = changedFiles.slice(0, 20).join(', ');

  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 600,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You automate project tracking after a GitHub push. Return ONLY a JSON object with:\n' +
            '- "completedTasks": array (max 5) of { "taskId": "<exact id after id:>", "reason": "<short 5-12 word reason>" } for open tasks clearly completed by these commits/files. Be conservative: return [] if unsure.\n' +
            '- "update": { "title": "<client-friendly title, max 70 chars>", "summary": "<1-2 simple non-technical sentences for the client>", "completed": ["<1-4 plain-English bullet points>"] }',
        },
        {
          role: 'user',
          content:
            `Project: ${project.name}${project.clientName ? ` (Client: ${project.clientName})` : ''}\n` +
            `Commits:\n${commitLines || 'None'}\n` +
            `Changed files: ${fileLines || 'Not provided'}\n` +
            `Open tasks:\n${taskLines || 'None'}`,
        },
      ],
    }),
  });

  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const raw = data?.choices?.[0]?.message?.content?.trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  }
}

function buildFallbackUpdate(project, commits, changedFiles, completedTasks) {
  const head = commits[0] || { sha: '', message: 'Recent code updates' };
  const completed = completedTasks.length
    ? completedTasks.map((t) => t.title)
    : commits.slice(0, 4).map((c) => c.message).filter(Boolean);
  return {
    title: `Progress update: ${head.message}`.slice(0, 80),
    summary: `New updates (${head.sha || 'latest push'}) were pushed to ${project.name}${
      changedFiles.length ? ` across ${changedFiles.length} file${changedFiles.length === 1 ? '' : 's'}` : ''
    }.`,
    completed: completed.slice(0, 5),
  };
}

export async function runAutopilotForProject({
  project,
  trigger = 'webhook',
  event = 'push',
  repo = '',
  branch = '',
  commits = [],
  changedFiles = [],
  author = '',
}) {
  const cfg = project.autopilot || {};
  const head = commits[0] || { sha: '', message: '', author: author || '' };
  const shortSha = String(head.sha || '').slice(0, 7);
  const headMessage = String(head.message || '').split('\n')[0].trim();
  const targetBranch = String(cfg.branch || '').trim();

  if (trigger !== 'manual' && targetBranch && branch && targetBranch.toLowerCase() !== branch.toLowerCase()) {
    return AutopilotRun.create({
      project: project._id,
      trigger,
      event,
      repo,
      branch,
      commitSha: shortSha,
      commitMessage: headMessage,
      author: head.author || author,
      status: 'skipped',
      summary: `Skipped: push was on "${branch}", watching "${targetBranch}".`,
    });
  }

  if (trigger !== 'manual' && shortSha && cfg.lastCommitSha === shortSha) {
    return AutopilotRun.create({
      project: project._id,
      trigger,
      event,
      repo,
      branch,
      commitSha: shortSha,
      commitMessage: headMessage,
      author: head.author || author,
      status: 'skipped',
      summary: `Skipped duplicate run for commit ${shortSha}.`,
    });
  }

  const allTasks = await Task.find({ project: project._id });
  const openTasks = allTasks.filter((t) => t.status !== 'Completed' && t.status !== 'Done');
  const openById = new Map(openTasks.map((t) => [t._id.toString(), t]));

  let aiResult = null;
  let aiUsed = false;
  try {
    const apiKey = await resolveOwnerGroqKey(project.owner);
    if (apiKey && (openTasks.length > 0 || cfg.clientUpdateMode !== 'off')) {
      aiResult = await analyzeWithGroq({ apiKey, project, openTasks, commits, changedFiles });
      aiUsed = Boolean(aiResult);
    }
  } catch {
    aiResult = null;
  }

  const matchedTasks = [];
  if (cfg.autoCompleteTasks !== false && openTasks.length > 0) {
    const seen = new Set();
    if (Array.isArray(aiResult?.completedTasks)) {
      for (const item of aiResult.completedTasks.slice(0, 5)) {
        const tid = String(item?.taskId || '').trim();
        const doc = openById.get(tid);
        if (!doc || seen.has(tid)) continue;
        seen.add(tid);
        matchedTasks.push({
          doc,
          taskId: doc._id,
          title: doc.title,
          reason: String(item.reason || 'Completed in pushed commit').slice(0, 140),
        });
      }
    }
    if (matchedTasks.length === 0) {
      for (const item of matchTasksDeterministic(openTasks, commits, changedFiles)) {
        const doc = openById.get(item.taskId);
        if (!doc || seen.has(item.taskId)) continue;
        seen.add(item.taskId);
        matchedTasks.push({ doc, taskId: doc._id, title: doc.title, reason: item.reason });
      }
    }
  }

  const updatedTaskDocs = [];
  for (const item of matchedTasks) {
    item.doc.status = 'Completed';
    await item.doc.save();
    updatedTaskDocs.push(item.doc);
  }
  if (updatedTaskDocs.length > 0) {
    emitToProject(project._id, 'project:tasks', {
      action: 'upsert',
      projectId: project._id.toString(),
      tasks: updatedTaskDocs,
    });
  }

  // Auto-complete milestones when every linked task is done
  const milestonesCompleted = [];
  if (cfg.autoCompleteMilestones !== false && Array.isArray(project.milestones) && project.milestones.length > 0) {
    const refreshedTasks = updatedTaskDocs.length > 0 ? await Task.find({ project: project._id }).lean() : allTasks;
    for (const ms of project.milestones) {
      if (ms.done) continue;
      const linked = refreshedTasks.filter((t) => t.milestoneId && t.milestoneId.toString() === ms._id.toString());
      if (linked.length > 0 && linked.every((t) => t.status === 'Completed' || t.status === 'Done')) {
        ms.done = true;
        milestonesCompleted.push({ milestoneId: ms._id, label: ms.label });
      }
    }
  }

  project.autopilot = {
    ...(project.autopilot?.toObject ? project.autopilot.toObject() : project.autopilot || {}),
    lastRunAt: new Date(),
    lastCommitSha: shortSha || cfg.lastCommitSha || '',
  };
  await project.save();

  if (milestonesCompleted.length > 0) {
    const cleanProject = project.toObject();
    delete cleanProject.sharePasscode;
    if (cleanProject.autopilot) delete cleanProject.autopilot.webhookSecret;
    emitToProject(project._id, 'project:updated', { project: cleanProject });

    const total = project.milestones.length || 1;
    const doneCount = project.milestones.filter((m) => m.done).length;
    const progress = Math.round((doneCount / total) * 100);
    if (project.clientEmail) {
      for (const ms of milestonesCompleted) {
        notifyClientMilestone({
          to: project.clientEmail,
          clientName: project.clientName,
          project,
          milestoneLabel: ms.label,
          progress,
        });
      }
    }
  }

  let createdUpdate = null;
  const updateMode = cfg.clientUpdateMode || 'draft';
  if (updateMode !== 'off' && commits.length > 0) {
    const fallback = buildFallbackUpdate(project, commits, changedFiles, matchedTasks);
    const aiUpd = aiResult?.update && typeof aiResult.update === 'object' ? aiResult.update : null;
    const updateStatus = updateMode === 'publish' ? 'Published' : 'Draft';
    const inProgress = openTasks
      .filter((t) => t.status === 'In progress' && !matchedTasks.some((m) => m.taskId.toString() === t._id.toString()))
      .slice(0, 3)
      .map((t) => t.title);

    createdUpdate = await Update.create({
      project: project._id,
      owner: project.owner,
      title: String(aiUpd?.title || fallback.title).trim().slice(0, 100),
      summary: String(aiUpd?.summary || fallback.summary).trim().slice(0, 500),
      completed:
        Array.isArray(aiUpd?.completed) && aiUpd.completed.filter(Boolean).length
          ? aiUpd.completed.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
          : fallback.completed,
      inProgress,
      blockers: [],
      status: updateStatus,
    });

    emitToProject(project._id, 'project:update', {
      projectId: project._id.toString(),
      update: createdUpdate,
    });

    if (updateStatus === 'Published' && project.clientEmail) {
      notifyClientUpdate({
        to: project.clientEmail,
        clientName: project.clientName,
        project,
        update: createdUpdate,
      });
    }
  }

  const parts = [];
  if (matchedTasks.length) parts.push(`${matchedTasks.length} task${matchedTasks.length === 1 ? '' : 's'} completed`);
  if (milestonesCompleted.length) {
    parts.push(`${milestonesCompleted.length} milestone${milestonesCompleted.length === 1 ? '' : 's'} finished`);
  }
  if (createdUpdate) {
    parts.push(`client update ${createdUpdate.status === 'Published' ? 'published' : 'drafted'}`);
  }
  const summary = parts.length
    ? `Autopilot (${shortSha || 'push'}): ${parts.join(' · ')}.`
    : `Autopilot checked push ${shortSha || ''} — no open tasks matched.`;

  if (parts.length > 0) {
    const chatMsg = await Message.create({
      project: project._id,
      senderRole: 'developer',
      senderName: 'Tusk Autopilot',
      text: summary,
    });
    emitToProject(project._id, 'project:message', {
      projectId: project._id.toString(),
      message: chatMsg,
    });
  }

  const run = await AutopilotRun.create({
    project: project._id,
    trigger,
    event,
    repo,
    branch,
    commitSha: shortSha,
    commitMessage: headMessage,
    author: head.author || author,
    status: 'completed',
    summary,
    tasksCompleted: matchedTasks.map((m) => ({ taskId: m.taskId, title: m.title, reason: m.reason })),
    milestonesCompleted,
    updateId: createdUpdate?._id || null,
    updateTitle: createdUpdate?.title || '',
    updateStatus: createdUpdate?.status || '',
    aiUsed,
  });

  emitToProject(project._id, 'project:autopilot', {
    projectId: project._id.toString(),
    run,
  });

  await notifyProjectTeam(project, {
    type: 'update',
    tone: parts.length ? 'green' : 'blue',
    title: `Autopilot · ${project.name}`,
    body: summary,
    href: `/projects/${project._id}/autopilot`,
  });

  return run;
}

export async function fetchLatestGithubPush({ slug, token = '', branch = '' }) {
  const baseHeaders = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Tusk-App',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  let activeHeaders = token ? { ...baseHeaders, Authorization: `Bearer ${token}` } : baseHeaders;

  const cleanBranch = String(branch || '').trim();
  const branchParam = cleanBranch ? `&sha=${encodeURIComponent(cleanBranch)}` : '';
  const commitsUrl = `${GITHUB_API}/repos/${slug}/commits?per_page=5${branchParam}`;
  let commitsRes = await fetch(commitsUrl, { headers: activeHeaders });
  let commitsRaw = await commitsRes.json().catch(() => null);

  // If saved GitHub OAuth token expired/revoked, fall back to unauthenticated API for public repos
  if (commitsRes.status === 401 && token) {
    activeHeaders = baseHeaders;
    commitsRes = await fetch(commitsUrl, { headers: activeHeaders });
    commitsRaw = await commitsRes.json().catch(() => null);
    if (!commitsRes.ok) {
      const err = new Error(
        'Your GitHub connection expired (Bad credentials). Go to GitHub Activity → Disconnect and reconnect GitHub.',
      );
      err.status = 401;
      throw err;
    }
  }

  if (!commitsRes.ok || !Array.isArray(commitsRaw) || commitsRaw.length === 0) {
    const err = new Error(commitsRaw?.message || `Could not read commits from ${slug}.`);
    err.status = commitsRes.status;
    throw err;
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
        { headers: activeHeaders },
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

  return { commits, changedFiles, branch: cleanBranch || 'default' };
}

let pollerTimer = null;
let pollInFlight = false;

// shortcut: single-process interval poller for localhost/no-webhook repos; move to a queue worker if running multiple server replicas
export function startAutopilotPoller(intervalMs = 60_000) {
  if (pollerTimer) return pollerTimer;

  const tick = async () => {
    if (pollInFlight) return;
    pollInFlight = true;
    try {
      const projects = await Project.find({ 'autopilot.enabled': true, repoUrl: { $ne: '' } });
      for (const project of projects) {
        const slug = parseRepoSlug(project.repoUrl);
        if (!slug) continue;
        try {
          const owner = await User.findById(project.owner).select('+githubAccessToken');
          const token = decryptSecret(owner?.githubAccessToken);
          const { commits, changedFiles, branch } = await fetchLatestGithubPush({
            slug,
            token,
            branch: project.autopilot?.branch || '',
          });
          const latestSha = commits[0]?.sha || '';
          if (!latestSha) continue;

          // Seed baseline SHA on first poll so old history doesn't fire unexpectedly
          if (!project.autopilot?.lastCommitSha) {
            project.autopilot.lastCommitSha = latestSha;
            await project.save();
            continue;
          }

          if (latestSha === project.autopilot.lastCommitSha) continue;

          await runAutopilotForProject({
            project,
            trigger: 'poll',
            event: 'push',
            repo: slug,
            branch,
            commits,
            changedFiles,
            author: commits[0]?.author || 'developer',
          });
        } catch {
          /* ignore transient GitHub/network errors on background poll */
        }
      }
    } catch {
      /* ignore DB errors during poll */
    } finally {
      pollInFlight = false;
    }
  };

  pollerTimer = setInterval(tick, intervalMs);
  if (typeof pollerTimer.unref === 'function') pollerTimer.unref();
  return pollerTimer;
}

const DAY_MS = 86_400_000;

export function getIsoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function findOverdueTasks(tasks = [], now = new Date()) {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return tasks.filter((t) => {
    if (!t?.dueDate) return false;
    if (t.status === 'Completed' || t.status === 'Done') return false;
    const dueMs = new Date(t.dueDate).getTime();
    return Number.isFinite(dueMs) && dueMs < startOfToday;
  });
}

export function isProjectStale({ latestPublishedAt = null, projectCreatedAt = null, staleDays = 7, now = new Date() }) {
  const threshold = Number(staleDays || 0);
  if (threshold <= 0) return { stale: false, daysSince: 0 };
  const ref = latestPublishedAt || projectCreatedAt;
  if (!ref) return { stale: false, daysSince: 0 };
  const diffDays = Math.floor((now.getTime() - new Date(ref).getTime()) / DAY_MS);
  return { stale: diffDays >= threshold, daysSince: Math.max(0, diffDays) };
}

async function generateDigestWithGroq({ apiKey, project, completedRecent, inProgress, overdue, commits, progress }) {
  const model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      max_tokens: 550,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'Write a friendly weekly client progress digest for a software project. Return ONLY a JSON object with:\n' +
            '- "title": string (max 70 chars, e.g. "Weekly progress digest — Mar 14")\n' +
            '- "summary": string (2 concise plain-English sentences for a non-technical client)\n' +
            '- "completed": array of 1-5 plain-English completed bullets\n' +
            '- "inProgress": array of 0-4 active work bullets\n' +
            '- "blockers": array of 0-3 risks/overdue notes (empty array if none)',
        },
        {
          role: 'user',
          content:
            `Project: ${project.name}${project.clientName ? ` (Client: ${project.clientName})` : ''} · Milestone progress: ${progress}%\n` +
            `Completed this week:\n${completedRecent.map((t) => `- ${t.title}`).join('\n') || 'None'}\n` +
            `In progress:\n${inProgress.map((t) => `- ${t.title}`).join('\n') || 'None'}\n` +
            `Overdue tasks:\n${overdue.map((t) => `- ${t.title}`).join('\n') || 'None'}\n` +
            `Recent commits:\n${commits.map((c) => `- (${c.sha}) ${c.message}`).join('\n') || 'None'}`,
        },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const raw = data?.choices?.[0]?.message?.content?.trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : null;
  }
}

export async function runWeeklyDigestForProject({ project, trigger = 'schedule', now = new Date() }) {
  const cfg = project.autopilot || {};
  const weekKey = getIsoWeekKey(now);
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS);

  const tasks = await Task.find({ project: project._id }).sort({ updatedAt: -1 });
  const completedRecent = tasks.filter(
    (t) => (t.status === 'Completed' || t.status === 'Done') && new Date(t.updatedAt) >= sevenDaysAgo,
  );
  const inProgress = tasks.filter((t) => t.status === 'In progress').slice(0, 5);
  const overdue = findOverdueTasks(tasks, now).slice(0, 5);

  const milestones = Array.isArray(project.milestones) ? project.milestones : [];
  const doneMilestones = milestones.filter((m) => m.done).length;
  const progress = milestones.length ? Math.round((doneMilestones / milestones.length) * 100) : 0;

  let commits = [];
  const slug = parseRepoSlug(project.repoUrl);
  if (slug) {
    try {
      const owner = await User.findById(project.owner).select('+githubAccessToken');
      const token = decryptSecret(owner?.githubAccessToken);
      const pushData = await fetchLatestGithubPush({ slug, token, branch: cfg.branch || '' });
      commits = pushData.commits || [];
    } catch {
      commits = [];
    }
  }

  let aiDigest = null;
  let aiUsed = false;
  try {
    const apiKey = await resolveOwnerGroqKey(project.owner);
    if (apiKey) {
      aiDigest = await generateDigestWithGroq({
        apiKey,
        project,
        completedRecent,
        inProgress,
        overdue,
        commits,
        progress,
      });
      aiUsed = Boolean(aiDigest);
    }
  } catch {
    aiDigest = null;
  }

  const dateLabel = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const fallbackCompleted = completedRecent.length
    ? completedRecent.slice(0, 5).map((t) => t.title)
    : commits.length
      ? commits.slice(0, 4).map((c) => c.message)
      : [`Continued work on ${project.name} (${progress}% milestones complete)`];

  const updateStatus = cfg.weeklyDigestMode === 'publish' ? 'Published' : 'Draft';
  const createdUpdate = await Update.create({
    project: project._id,
    owner: project.owner,
    title: String(aiDigest?.title || `Weekly progress digest — ${dateLabel}`).trim().slice(0, 100),
    summary: String(
      aiDigest?.summary ||
        `Here is your weekly recap for ${project.name}: ${completedRecent.length} task${
          completedRecent.length === 1 ? '' : 's'
        } completed this week, with ${inProgress.length} currently in progress (${progress}% milestone progress).`,
    )
      .trim()
      .slice(0, 500),
    completed:
      Array.isArray(aiDigest?.completed) && aiDigest.completed.filter(Boolean).length
        ? aiDigest.completed.map((s) => String(s).trim()).filter(Boolean).slice(0, 5)
        : fallbackCompleted,
    inProgress:
      Array.isArray(aiDigest?.inProgress) && aiDigest.inProgress.filter(Boolean).length
        ? aiDigest.inProgress.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
        : inProgress.map((t) => t.title),
    blockers:
      Array.isArray(aiDigest?.blockers) && aiDigest.blockers.filter(Boolean).length
        ? aiDigest.blockers.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
        : overdue.map((t) => `Overdue: ${t.title}`),
    status: updateStatus,
  });

  emitToProject(project._id, 'project:update', {
    projectId: project._id.toString(),
    update: createdUpdate,
  });

  if (updateStatus === 'Published' && project.clientEmail) {
    notifyClientUpdate({
      to: project.clientEmail,
      clientName: project.clientName,
      project,
      update: createdUpdate,
    });
  }

  project.autopilot = {
    ...(project.autopilot?.toObject ? project.autopilot.toObject() : project.autopilot || {}),
    lastDigestWeekKey: weekKey,
    lastRunAt: now,
  };
  await project.save();

  const summary = `Weekly digest ${updateStatus === 'Published' ? 'published' : 'drafted'}: ${createdUpdate.title}`;
  const run = await AutopilotRun.create({
    project: project._id,
    trigger,
    event: 'weekly_digest',
    repo: slug,
    status: 'completed',
    summary,
    updateId: createdUpdate._id,
    updateTitle: createdUpdate.title,
    updateStatus: createdUpdate.status,
    aiUsed,
  });

  emitToProject(project._id, 'project:autopilot', {
    projectId: project._id.toString(),
    run,
  });

  await notifyProjectTeam(project, {
    type: 'update',
    tone: 'green',
    title: `Weekly digest · ${project.name}`,
    body: summary,
    href: `/updates/${createdUpdate._id}/edit`,
  });

  return run;
}

export async function runWatchdogsForProject({ project, trigger = 'schedule', now = new Date() }) {
  const cfg = project.autopilot || {};
  const todayKey = now.toISOString().slice(0, 10);
  const owner = await User.findById(project.owner);
  const results = { overdueRun: null, staleRun: null, overdueCount: 0, staleDaysSince: 0 };
  let dirty = false;

  // 1. Overdue task watchdog
  const shouldCheckOverdue =
    cfg.overdueAlertsEnabled !== false && (trigger === 'manual' || cfg.lastOverdueAlertDate !== todayKey);
  if (shouldCheckOverdue) {
    const tasks = await Task.find({ project: project._id });
    const overdue = findOverdueTasks(tasks, now);
    results.overdueCount = overdue.length;

    if (overdue.length > 0) {
      const titles = overdue.slice(0, 6).map((t) => `${t.title} (due ${new Date(t.dueDate).toISOString().slice(0, 10)})`);
      const summary = `${overdue.length} overdue task${overdue.length === 1 ? '' : 's'} need attention: ${overdue
        .slice(0, 3)
        .map((t) => t.title)
        .join(', ')}.`;

      results.overdueRun = await AutopilotRun.create({
        project: project._id,
        trigger,
        event: 'overdue_watchdog',
        status: 'completed',
        summary,
      });

      emitToProject(project._id, 'project:autopilot', {
        projectId: project._id.toString(),
        run: results.overdueRun,
      });

      await notifyProjectTeam(project, {
        type: 'task',
        tone: 'orange',
        title: `Overdue tasks · ${project.name}`,
        body: summary,
        href: `/projects/${project._id}?tab=overview`,
      });

      if (owner?.email && owner.emailNotifications !== false) {
        notifyDevWatchdog({
          to: owner.email,
          recipientName: owner.name,
          project,
          title: `${overdue.length} overdue task${overdue.length === 1 ? '' : 's'}`,
          summary: `You have ${overdue.length} open task${overdue.length === 1 ? '' : 's'} past due on ${project.name}:`,
          items: titles,
          ctaLabel: 'Review tasks',
          ctaUrl: buildProjectUrl(project),
        });
      }

      project.autopilot.lastOverdueAlertDate = todayKey;
      dirty = true;
    }
  }

  // 2. Stale client update watchdog
  const staleDays = Number(cfg.staleUpdateDays ?? 7);
  const shouldCheckStale =
    project.status !== 'Done' && staleDays > 0 && (trigger === 'manual' || cfg.lastStaleAlertDate !== todayKey);
  if (shouldCheckStale) {
    const latestPublished = await Update.findOne({ project: project._id, status: 'Published' })
      .sort({ updatedAt: -1 })
      .select('updatedAt createdAt')
      .lean();
    const staleInfo = isProjectStale({
      latestPublishedAt: latestPublished?.updatedAt || latestPublished?.createdAt || null,
      projectCreatedAt: project.createdAt,
      staleDays,
      now,
    });
    results.staleDaysSince = staleInfo.daysSince;

    if (staleInfo.stale) {
      const summary = latestPublished
        ? `No published client update in ${staleInfo.daysSince} days (threshold: ${staleDays}d).`
        : `No client update has been published yet (${staleInfo.daysSince} days since project started).`;

      results.staleRun = await AutopilotRun.create({
        project: project._id,
        trigger,
        event: 'stale_watchdog',
        status: 'completed',
        summary,
      });

      emitToProject(project._id, 'project:autopilot', {
        projectId: project._id.toString(),
        run: results.staleRun,
      });

      await notifyProjectTeam(project, {
        type: 'update',
        tone: 'orange',
        title: `Time to update client · ${project.name}`,
        body: summary,
        href: `/updates/new?project=${project._id}`,
      });

      if (owner?.email && owner.emailNotifications !== false) {
        notifyDevWatchdog({
          to: owner.email,
          recipientName: owner.name,
          project,
          title: 'Client hasn’t received an update recently',
          summary,
          ctaLabel: 'Write client update',
          ctaUrl: `${buildProjectUrl(project)}/updates`,
        });
      }

      project.autopilot.lastStaleAlertDate = todayKey;
      dirty = true;
    }
  }

  if (dirty) {
    project.autopilot.lastRunAt = now;
    await project.save();
  }

  return results;
}

let scheduleTimer = null;
let scheduleInFlight = false;

// shortcut: single-process interval scheduler; move to a dedicated cron/queue worker if scaling to multiple replicas
export function startScheduledWatchdog(intervalMs = 15 * 60_000) {
  if (scheduleTimer) return scheduleTimer;

  const tick = async () => {
    if (scheduleInFlight) return;
    scheduleInFlight = true;
    try {
      const now = new Date();
      const weekKey = getIsoWeekKey(now);
      const dayOfWeek = now.getDay();
      const projects = await Project.find({ status: { $ne: 'Done' } });

      for (const project of projects) {
        const cfg = project.autopilot || {};
        try {
          const digestDay = Number.isInteger(cfg.weeklyDigestDay) ? cfg.weeklyDigestDay : 5;
          if (cfg.weeklyDigestEnabled && dayOfWeek === digestDay && cfg.lastDigestWeekKey !== weekKey) {
            await runWeeklyDigestForProject({ project, trigger: 'schedule', now });
          }
          await runWatchdogsForProject({ project, trigger: 'schedule', now });
        } catch {
          /* ignore per-project watchdog errors so other projects still run */
        }
      }
    } catch {
      /* ignore transient DB errors */
    } finally {
      scheduleInFlight = false;
    }
  };

  scheduleTimer = setInterval(tick, intervalMs);
  if (typeof scheduleTimer.unref === 'function') scheduleTimer.unref();
  return scheduleTimer;
}
