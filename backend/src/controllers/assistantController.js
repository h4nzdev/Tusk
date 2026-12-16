import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { decryptSecret } from '../utils/secret.js';
import { parseRepoSlug } from './githubController.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { User } from '../models/User.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';

export function getDailyAiLimit(plan) {
  const paid = Number(process.env.AI_DAILY_LIMIT_PAID || 30);
  const free = Number(process.env.AI_DAILY_LIMIT_FREE || 5);
  return plan === 'paid' ? (Number.isFinite(paid) && paid > 0 ? paid : 30) : (Number.isFinite(free) && free > 0 ? free : 5);
}

async function consumeAiQuota(reqUser) {
  if (reqUser.role === 'admin') return { limit: 999, remaining: 999 };
  const today = new Date().toISOString().slice(0, 10);
  const limit = getDailyAiLimit(reqUser.plan);
  const user = await User.findById(reqUser._id);
  if (!user) throw new AppError('User not found.', 401);

  const usedToday = user.aiUsageDate === today ? Number(user.aiUsageCount || 0) : 0;
  if (usedToday >= limit) {
    throw new AppError(
      reqUser.plan === 'paid'
        ? `You reached today's AI limit (${limit}/day). It resets tomorrow.`
        : `Free plan includes ${limit} AI uses per day. Upgrade to Tusk Complete for more.`,
      429,
    );
  }

  user.aiUsageDate = today;
  user.aiUsageCount = usedToday + 1;
  await user.save();
  return { limit, remaining: Math.max(0, limit - user.aiUsageCount) };
}

const PREFERRED_MODELS = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3-32b',
];

let cachedModel = '';

async function pickAvailableModel(apiKey) {
  const res = await fetch(GROQ_MODELS_URL, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await res.json().catch(() => null);
  const ids = (Array.isArray(data?.data) ? data.data : [])
    .map((m) => m?.id)
    .filter((id) => typeof id === 'string' && !/whisper|guard|tts|audio|safeguard/i.test(id));
  if (!ids.length) return '';
  for (const preferred of PREFERRED_MODELS) {
    if (ids.includes(preferred)) return preferred;
  }
  return ids[0];
}

async function callGroq(apiKey, model, messages, extra = {}) {
  const groqRes = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 700,
      ...extra,
      messages,
    }),
  });
  const data = await groqRes.json().catch(() => null);
  return { ok: groqRes.ok, status: groqRes.status, data };
}

async function runGroqWithFallback(apiKey, messages, extra = {}) {
  let model = cachedModel || process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
  let result = await callGroq(apiKey, model, messages, extra);

  const errCode = result.data?.error?.code || '';
  const errMsg = result.data?.error?.message || '';
  if (!result.ok && (result.status === 404 || errCode === 'model_not_found' || /does not exist|do not have access/i.test(errMsg))) {
    const fallbackModel = await pickAvailableModel(apiKey);
    if (fallbackModel && fallbackModel !== model) {
      model = fallbackModel;
      cachedModel = fallbackModel;
      result = await callGroq(apiKey, model, messages, extra);
    }
  }

  if (!result.ok) {
    throw new AppError(result.data?.error?.message || `Groq API error (${result.status}).`, 502);
  }
  return { model, content: result.data?.choices?.[0]?.message?.content?.trim() || '' };
}

export const chat = asyncHandler(async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new AppError('GROQ_API_KEY is missing. Add it to backend/.env.', 503);
  }

  const message = String(req.body.message || '').trim();
  if (!message) throw new AppError('Message is required.', 400);
  const quota = await consumeAiQuota(req.user);

  const projectId = req.body.projectId ? String(req.body.projectId) : null;
  const projectFilter = { owner: req.user._id };
  if (projectId) projectFilter._id = projectId;

  const projects = await Project.find(projectFilter).sort({ updatedAt: -1 }).limit(10);
  const projectIds = projects.map((p) => p._id);

  const [tasks, updates, userDoc] = await Promise.all([
    Task.find({ owner: req.user._id, ...(projectId ? { project: projectId } : { project: { $in: projectIds } }) })
      .sort({ updatedAt: -1 })
      .limit(40),
    Update.find({ owner: req.user._id, ...(projectId ? { project: projectId } : { project: { $in: projectIds } }) })
      .sort({ createdAt: -1 })
      .limit(15),
    User.findById(req.user._id).select('+githubAccessToken'),
  ]);

  const ghToken = decryptSecret(userDoc?.githubAccessToken);
  const ghHeaders = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Tusk-App',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
  };

  const repoProjects = projects.filter((p) => parseRepoSlug(p.repoUrl)).slice(0, 3);
  const githubSummaries = await Promise.all(
    repoProjects.map(async (p) => {
      const slug = parseRepoSlug(p.repoUrl);
      try {
        const [cRes, prRes] = await Promise.all([
          fetch(`https://api.github.com/repos/${slug}/commits?per_page=5`, { headers: ghHeaders }),
          fetch(`https://api.github.com/repos/${slug}/pulls?state=all&per_page=5`, { headers: ghHeaders }),
        ]);
        const commitsRaw = cRes.ok ? await cRes.json().catch(() => []) : [];
        const pullsRaw = prRes.ok ? await prRes.json().catch(() => []) : [];
        const commits = (Array.isArray(commitsRaw) ? commitsRaw : []).map((c) => ({
          repo: slug,
          sha: String(c.sha || '').slice(0, 7),
          message: String(c.commit?.message || '').split('\n')[0],
          author: c.author?.login || c.commit?.author?.name || 'unknown',
          date: c.commit?.author?.date ? String(c.commit.author.date).slice(0, 16).replace('T', ' ') : '',
        }));
        const pulls = (Array.isArray(pullsRaw) ? pullsRaw : []).map((pr) => ({
          repo: slug,
          number: pr.number,
          title: pr.title,
          author: pr.user?.login || 'unknown',
          state: pr.merged_at ? 'Merged' : pr.state === 'open' ? 'Open' : 'Closed',
        }));
        return { slug, commits, pulls };
      } catch {
        return { slug, commits: [], pulls: [] };
      }
    }),
  );

  const allCommits = githubSummaries.flatMap((g) => g.commits);
  const allPulls = githubSummaries.flatMap((g) => g.pulls);

  const contextLines = [
    `User: ${req.user.name} (${req.user.email})`,
    `Projects (${projects.length}):`,
    ...projects.map((p) => {
      const ms = (p.milestones || []).map((m) => `${m.done ? '[x]' : '[ ]'} ${m.label}`).join(', ');
      return `- ${p.name} | Client: ${p.clientName || 'N/A'} | Status: ${p.status} | Repo: ${p.repoUrl || 'none'} | Milestones: ${ms || 'none'}`;
    }),
    `Tasks (${tasks.length}):`,
    ...tasks.map(
      (t) =>
        `- [${t.status}] ${t.title} (Priority: ${t.priority}${t.dueDate ? `, Due: ${t.dueDate.toISOString().slice(0, 10)}` : ''})`,
    ),
    `Recent updates (${updates.length}):`,
    ...updates.map(
      (u) =>
        `- [${u.status}] ${u.title}: ${u.summary || 'No summary'}${u.blockers?.length ? ` | Blockers: ${u.blockers.join('; ')}` : ''}`,
    ),
    `Latest GitHub commits (${allCommits.length}):`,
    ...allCommits.map((c) => `- ${c.repo} (${c.sha}) by ${c.author} at ${c.date}: ${c.message}`),
    `Recent GitHub pull requests (${allPulls.length}):`,
    ...allPulls.map((pr) => `- ${pr.repo} PR #${pr.number} [${pr.state}] by ${pr.author}: ${pr.title}`),
  ].join('\n');

  const history = Array.isArray(req.body.history)
    ? req.body.history
        .slice(-10)
        .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m?.text === 'string')
        .map((m) => ({ role: m.role, content: m.text.slice(0, 2000) }))
    : [];

  const payloadMessages = [
    {
      role: 'system',
      content:
        'You are Tusk Assistant, a concise project management assistant with Generative UI cards.\n' +
        'Answer using ONLY the workspace data below. Return ONLY a JSON object with:\n' +
        '- "reply": string (1-2 concise sentences; let the UI cards show the detailed lists/numbers instead of repeating every task in text)\n' +
        '- "blockTypes": array of 0 to 2 widget names to render below your reply, chosen from:\n' +
        '  * "progress" — project progress ring & completion metrics (use for progress/status/overview questions)\n' +
        '  * "tasks" — list of current/overdue tasks (use when asked about tasks, blockers, overdue, or what is in progress)\n' +
        '  * "timeline" — milestones roadmap (use when asked about milestones, phases, or schedule)\n' +
        '  * "features" — task breakdown bar chart by status (use for summaries/workload/stats)\n' +
        '  * "github" — latest commits, who pushed, and pull requests (use when asked about GitHub, commits, pushes, PRs, or who worked on what)\n' +
        '  * [] — empty array for simple greetings or general chat that needs no card\n\n' +
        contextLines,
    },
    ...history,
    { role: 'user', content: message },
  ];

  const { model, content } = await runGroqWithFallback(apiKey, payloadMessages, {
    response_format: { type: 'json_object' },
  });
  if (!content) throw new AppError('Groq returned an empty response.', 502);

  let parsed = null;
  try {
    parsed = JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) {
      try { parsed = JSON.parse(match[0]); } catch { parsed = null; }
    }
  }

  const reply = String(parsed?.reply || content).trim();
  const requestedBlocks = Array.isArray(parsed?.blockTypes) ? parsed.blockTypes.slice(0, 2) : [];

  const primaryProject = projects[0] || null;
  const doneTasks = tasks.filter((t) => t.status === 'Done' || t.status === 'Completed').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'In progress').length;
  const todoTasks = tasks.filter((t) => t.status === 'To do').length;
  const nowMs = Date.now();
  const overdueTasks = tasks.filter(
    (t) => t.dueDate && t.status !== 'Done' && t.status !== 'Completed' && new Date(t.dueDate).getTime() < nowMs,
  );
  const milestones = Array.isArray(primaryProject?.milestones) ? primaryProject.milestones : [];
  const doneMilestones = milestones.filter((m) => m.done).length;
  const percent = tasks.length
    ? Math.round((doneTasks / tasks.length) * 100)
    : milestones.length
      ? Math.round((doneMilestones / milestones.length) * 100)
      : 0;

  const blocks = [];
  for (const type of requestedBlocks) {
    if (type === 'progress' && primaryProject) {
      blocks.push({
        type: 'progress',
        title: primaryProject.name,
        status: primaryProject.status || 'Planning',
        percent,
        metrics: [
          { label: 'Tasks done', value: `${doneTasks}/${tasks.length}` },
          { label: 'In progress', value: String(inProgressTasks) },
          { label: 'Milestones', value: `${doneMilestones}/${milestones.length}` },
        ],
        dueLabel: primaryProject.clientName ? `Client: ${primaryProject.clientName}` : 'Live MongoDB workspace',
      });
    } else if (type === 'tasks' && tasks.length > 0) {
      blocks.push({
        type: 'tasks',
        title: primaryProject ? `${primaryProject.name} tasks` : 'Workspace tasks',
        tasks: tasks.slice(0, 6).map((t) => {
          const isOver = Boolean(t.dueDate && t.status !== 'Done' && new Date(t.dueDate).getTime() < nowMs);
          return {
            title: t.title,
            meta: `${t.status} · ${t.priority}${t.dueDate ? ` · Due ${t.dueDate.toISOString().slice(0, 10)}` : ''}`,
            state: isOver ? 'overdue' : 'normal',
          };
        }),
      });
    } else if (type === 'timeline' && milestones.length > 0) {
      blocks.push({
        type: 'timeline',
        title: `${primaryProject.name} milestones`,
        items: milestones.map((m) => {
          const linked = tasks.filter((t) => t.milestoneId && t.milestoneId.toString() === m._id.toString());
          const linkedDone = linked.filter((t) => t.status === 'Done' || t.status === 'Completed').length;
          return {
            label: m.label,
            meta: m.done ? 'Complete' : linked.length ? `${linkedDone}/${linked.length} tasks done` : 'Not started',
            state: m.done ? 'done' : linked.length ? 'active' : 'todo',
          };
        }),
      });
    } else if (type === 'features' && tasks.length > 0) {
      blocks.push({
        type: 'features',
        title: 'Task breakdown',
        items: [
          { label: 'Done', value: doneTasks, tone: 'green' },
          { label: 'In progress', value: inProgressTasks, tone: 'blue' },
          { label: 'To do', value: todoTasks, tone: 'gray' },
          ...(overdueTasks.length ? [{ label: 'Overdue', value: overdueTasks.length, tone: 'orange' }] : []),
        ],
      });
    } else if (type === 'github' && (allCommits.length > 0 || allPulls.length > 0)) {
      blocks.push({
        type: 'github',
        title: 'Latest GitHub activity',
        badge: 'Live',
        items: [
          ...allCommits.slice(0, 4).map((c) => ({
            repo: c.repo,
            detail: `${c.message} (${c.sha})`,
            meta: `${c.author} · ${c.date}`,
            tone: 'blue',
          })),
          ...allPulls.slice(0, 2).map((pr) => ({
            repo: pr.repo,
            detail: `PR #${pr.number}: ${pr.title}`,
            meta: `${pr.state} · ${pr.author}`,
            tone: pr.state === 'Merged' ? 'green' : 'orange',
          })),
        ],
      });
    }
  }

  const sources = [];
  if (projects.length) {
    sources.push({
      kind: 'Workspace',
      label: projectId && projects[0] ? projects[0].name : `${projects.length} project${projects.length === 1 ? '' : 's'}`,
      meta: 'MongoDB',
    });
  }
  if (tasks.length) {
    sources.push({ kind: 'Tasks', label: `${tasks.length} tasks`, meta: 'Live' });
  }
  if (allCommits.length || allPulls.length) {
    sources.push({
      kind: 'GitHub',
      label: githubSummaries[0]?.slug || 'Repository',
      meta: `${allCommits.length} commits`,
    });
  }
  if (updates.length) {
    sources.push({ kind: 'Update', label: updates[0].title, meta: 'Latest' });
  }

  res.json({ reply, blocks, model, sources, aiRemaining: quota.remaining, aiLimit: quota.limit });
});

export const draftTask = asyncHandler(async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new AppError('GROQ_API_KEY is missing. Add it to backend/.env.', 503);
  }

  const prompt = String(req.body.prompt || '').trim();
  if (!prompt) throw new AppError('Prompt is required.', 400);
  const quota = await consumeAiQuota(req.user);

  const projectName = String(req.body.projectName || '').trim();
  const today = new Date().toISOString().slice(0, 10);

  const messages = [
    {
      role: 'system',
      content:
        `You turn raw developer notes, client requests, or bug reports into a clean, well-written engineering task. Today is ${today}.\n` +
        'Return ONLY a JSON object with exact keys:\n' +
        '- "title": string (concise imperative title, max 70 chars, fix spelling/grammar)\n' +
        '- "description": string (clear summary followed by a short "Done when:" bullet checklist using "- " lines, plain text)\n' +
        '- "priority": "Low" | "Medium" | "High"\n' +
        '- "status": "To do" | "In progress" | "Done"\n' +
        '- "due": "YYYY-MM-DD" (infer from note, or default to 3 days from today)\n' +
        '- "github": string (PR/issue/branch ref if mentioned, e.g. "PR #42", otherwise "")',
    },
    {
      role: 'user',
      content: `${projectName ? `Project: ${projectName}\n` : ''}Note:\n${prompt}`,
    },
  ];

  const { model, content } = await runGroqWithFallback(apiKey, messages, {
    temperature: 0.25,
    response_format: { type: 'json_object' },
  });

  let parsed = null;
  try {
    parsed = JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) parsed = JSON.parse(match[0]);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new AppError('AI returned an unexpected format. Please try again.', 502);
  }

  const validPriorities = ['Low', 'Medium', 'High'];
  const validStatuses = ['To do', 'In progress', 'Done'];
  const due = /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.due || '')) ? String(parsed.due) : '';

  res.json({
    model,
    aiRemaining: quota.remaining,
    aiLimit: quota.limit,
    task: {
      title: String(parsed.title || '').trim().slice(0, 120),
      description: String(parsed.description || '').trim(),
      priority: validPriorities.includes(parsed.priority) ? parsed.priority : 'Medium',
      status: validStatuses.includes(parsed.status) ? parsed.status : 'To do',
      due,
      github: String(parsed.github || '').trim(),
    },
  });
});

export const draftTasks = asyncHandler(async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new AppError('GROQ_API_KEY is missing. Add it to backend/.env.', 503);
  }

  const milestoneLabel = String(req.body.milestoneLabel || '').trim();
  const projectName = String(req.body.projectName || '').trim();
  const projectDescription = String(req.body.projectDescription || '').trim();
  const prompt = String(req.body.prompt || '').trim();
  const existingTitles = Array.isArray(req.body.existingTitles)
    ? req.body.existingTitles.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 25)
    : [];

  if (!milestoneLabel && !prompt) {
    throw new AppError('Milestone name or prompt is required.', 400);
  }
  const quota = await consumeAiQuota(req.user);

  const messages = [
    {
      role: 'system',
      content:
        'You break a software project milestone (or rough notes) into 4 to 6 concrete, actionable engineering task titles.\n' +
        'Return ONLY a JSON object: { "titles": ["Task 1", "Task 2", ...] }\n' +
        'Rules: each title must be concise (max 70 chars), imperative, specific, and not duplicate any existing tasks.',
    },
    {
      role: 'user',
      content: [
        projectName ? `Project: ${projectName}` : '',
        projectDescription ? `Description: ${projectDescription}` : '',
        milestoneLabel ? `Milestone: ${milestoneLabel}` : '',
        existingTitles.length ? `Existing tasks (do not repeat): ${existingTitles.join('; ')}` : '',
        prompt ? `Additional notes / focus:\n${prompt}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];

  const { model, content } = await runGroqWithFallback(apiKey, messages, {
    temperature: 0.35,
    response_format: { type: 'json_object' },
  });

  let parsed = null;
  try {
    parsed = JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) parsed = JSON.parse(match[0]);
  }
  const rawList = Array.isArray(parsed?.titles) ? parsed.titles : [];
  const titles = rawList
    .map((item) => String(item || '').replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 10);

  if (!titles.length) {
    throw new AppError('AI could not generate tasks. Please try again.', 502);
  }

  res.json({ model, titles, aiRemaining: quota.remaining, aiLimit: quota.limit });
});
