import crypto from 'node:crypto';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { AutopilotRun } from '../models/AutopilotRun.js';
import { decryptSecret } from '../utils/secret.js';
import { notifyClientMilestone, notifyClientUpdate } from '../utils/mailer.js';
import { emitToProject, notifyProjectTeam } from '../utils/socket.js';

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

  if (trigger === 'webhook' && targetBranch && branch && targetBranch.toLowerCase() !== branch.toLowerCase()) {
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

  if (trigger === 'webhook' && shortSha && cfg.lastCommitSha === shortSha) {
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
      summary: `Skipped duplicate webhook for commit ${shortSha}.`,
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
