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

function buildGithubHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Tusk-App',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function decodeBase64Content(encoded) {
  if (!encoded) return '';
  try {
    return Buffer.from(String(encoded).replace(/\n/g, ''), 'base64').toString('utf8');
  } catch {
    return '';
  }
}

const CODE_EXT_RE = /\.(js|jsx|ts|tsx|py|go|rs|java|kt|rb|php|cs|vue|svelte|prisma|sql|yml|yaml|toml)$/i;
const IGNORE_PATH_RE = /(^|\/)(node_modules|dist|build|\.next|\.git|coverage|vendor|__pycache__|package-lock\.json|yarn\.lock|pnpm-lock\.yaml)(\/|$)/i;
const ENTRYPOINT_RE = /(server|app|index|main|routes|router|schema|store)\.[a-z]+$/i;

function pickKeyCodeFiles(paths, focusQuery = '', maxFiles = 3) {
  const candidates = paths.filter((p) => CODE_EXT_RE.test(p) && !IGNORE_PATH_RE.test(p));
  if (!candidates.length) return [];

  const keywords = String(focusQuery || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scored = candidates.map((filePath) => {
    const lower = filePath.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) score += 10;
    }
    if (ENTRYPOINT_RE.test(lower)) score += 4;
    if (/^(src|backend\/src|app|api|server)\//i.test(lower)) score += 2;
    const depth = filePath.split('/').length;
    score -= depth * 0.25;
    return { filePath, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxFiles).map((item) => item.filePath);
}

async function readRepoContext(slug, token, focusQuery = '') {
  const headers = buildGithubHeaders(token);
  const [infoRes, readmeRes, treeRes, pkgRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${slug}`, { headers }).catch(() => null),
    fetch(`https://api.github.com/repos/${slug}/readme`, { headers }).catch(() => null),
    fetch(`https://api.github.com/repos/${slug}/contents`, { headers }).catch(() => null),
    fetch(`https://api.github.com/repos/${slug}/contents/package.json`, { headers }).catch(() => null),
  ]);

  if (!infoRes || !infoRes.ok) {
    const errData = infoRes ? await infoRes.json().catch(() => null) : null;
    const status = infoRes?.status || 502;
    throw new AppError(
      status === 404 && !token
        ? 'Repository not found or private — connect your GitHub account first.'
        : errData?.message || `Could not read ${slug} from GitHub (${status}).`,
      status === 404 ? 404 : 502,
    );
  }

  const info = await infoRes.json().catch(() => ({}));
  const defaultBranch = info.default_branch || 'main';
  const readmeJson = readmeRes?.ok ? await readmeRes.json().catch(() => null) : null;
  const readmeText = decodeBase64Content(readmeJson?.content).trim().slice(0, 2500);

  const treeJson = treeRes?.ok ? await treeRes.json().catch(() => []) : [];
  const treeList = Array.isArray(treeJson) ? treeJson : [];
  const entries = treeList
    .slice(0, 30)
    .map((item) => (item.type === 'dir' ? `${item.name}/` : item.name));

  // Fetch compact recursive source tree + up to 2 extra root .md files in parallel
  const extraMdFiles = treeList
    .filter((item) => item.type === 'file' && /\.md$/i.test(item.name) && !/^readme\.md$/i.test(item.name))
    .slice(0, 2);

  const [gitTreeRes, ...extraMdResults] = await Promise.all([
    fetch(`https://api.github.com/repos/${slug}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`, { headers }).catch(() => null),
    ...extraMdFiles.map(async (file) => {
      try {
        const r = await fetch(`https://api.github.com/repos/${slug}/contents/${encodeURIComponent(file.name)}`, { headers });
        if (!r.ok) return null;
        const j = await r.json().catch(() => null);
        const text = decodeBase64Content(j?.content).trim().slice(0, 1200);
        return text ? { name: file.name, text } : null;
      } catch {
        return null;
      }
    }),
  ]);

  const extraDocs = extraMdResults.filter(Boolean);
  const gitTreeJson = gitTreeRes?.ok ? await gitTreeRes.json().catch(() => null) : null;
  const allBlobPaths = (Array.isArray(gitTreeJson?.tree) ? gitTreeJson.tree : [])
    .filter((node) => node.type === 'blob' && node.path && !IGNORE_PATH_RE.test(node.path))
    .map((node) => node.path);
  const sourceTree = allBlobPaths.filter((p) => CODE_EXT_RE.test(p) || /\.md$/i.test(p)).slice(0, 55);

  const keyCodePaths = pickKeyCodeFiles(allBlobPaths, focusQuery, 3);
  const codeFiles = (
    await Promise.all(
      keyCodePaths.map(async (filePath) => {
        try {
          const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
          const r = await fetch(`https://api.github.com/repos/${slug}/contents/${encodedPath}`, { headers });
          if (!r.ok) return null;
          const j = await r.json().catch(() => null);
          const text = decodeBase64Content(j?.content).trim().slice(0, 1200);
          return text ? { path: filePath, text } : null;
        } catch {
          return null;
        }
      }),
    )
  ).filter(Boolean);

  let dependencies = [];
  if (pkgRes?.ok) {
    const pkgJson = await pkgRes.json().catch(() => null);
    const pkgText = decodeBase64Content(pkgJson?.content);
    try {
      const parsedPkg = JSON.parse(pkgText);
      dependencies = Object.keys({
        ...(parsedPkg.dependencies || {}),
        ...(parsedPkg.devDependencies || {}),
      }).slice(0, 25);
    } catch { /* ignore */ }
  }

  return {
    slug,
    name: info.name || slug.split('/')[1] || slug,
    description: info.description || '',
    language: info.language || '',
    topics: Array.isArray(info.topics) ? info.topics : [],
    entries,
    sourceTree,
    codeFiles,
    dependencies,
    readmeText,
    extraDocs,
  };
}

export function getDailyAiLimit() {
  const limit = Number(process.env.AI_DAILY_LIMIT_FREE || 5);
  return Number.isFinite(limit) && limit > 0 ? limit : 5;
}

async function resolveGroqAccess(reqUser) {
  const user = await User.findById(reqUser._id).select('+groqApiKey');
  if (!user) throw new AppError('User not found.', 401);

  const ownKey = decryptSecret(user.groqApiKey);
  if (ownKey) {
    return { apiKey: ownKey, byok: true, limit: null, remaining: null };
  }

  const sharedKey = process.env.GROQ_API_KEY;
  if (!sharedKey) {
    throw new AppError('Add your own free Groq API key in Settings to use AI.', 503);
  }

  if (user.role === 'admin') {
    return { apiKey: sharedKey, byok: false, limit: 999, remaining: 999 };
  }

  const today = new Date().toISOString().slice(0, 10);
  const limit = getDailyAiLimit();
  const usedToday = user.aiUsageDate === today ? Number(user.aiUsageCount || 0) : 0;
  if (usedToday >= limit) {
    throw new AppError(
      `You've used all ${limit} free daily AI requests. Add your own free Groq API key in Settings for unlimited AI.`,
      429,
    );
  }

  user.aiUsageDate = today;
  user.aiUsageCount = usedToday + 1;
  await user.save();
  return { apiKey: sharedKey, byok: false, limit, remaining: Math.max(0, limit - user.aiUsageCount) };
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

  // Some Groq models fail strict json_object validation; retry once without response_format
  if (!result.ok && extra.response_format && (result.data?.error?.code === 'json_validate_failed' || /failed to generate json/i.test(result.data?.error?.message || ''))) {
    const restExtra = { ...extra };
    delete restExtra.response_format;
    result = await callGroq(apiKey, model, messages, restExtra);
  }

  if (!result.ok) {
    throw new AppError(result.data?.error?.message || `Groq API error (${result.status}).`, 502);
  }
  return { model, content: result.data?.choices?.[0]?.message?.content?.trim() || '' };
}

export const chat = asyncHandler(async (req, res) => {
  const message = String(req.body.message || '').trim();
  if (!message) throw new AppError('Message is required.', 400);
  const isClientPortal = Boolean(req.params?.token);
  if (isClientPortal && req.user.aiModules?.clientPortalAi === false) {
    throw new AppError('Client Portal AI is currently paused by the project owner to save AI tokens.', 403);
  }
  if (!isClientPortal && req.user.aiModules?.chat === false) {
    throw new AppError('Workspace AI Chat is turned off in Settings → AI & GitHub. Toggle it on anytime.', 403);
  }
  const commitChecksOn = req.user.aiModules?.commitChecks !== false;

  const { apiKey, byok, limit, remaining } = await resolveGroqAccess(req.user);

  const projectId = req.body.projectId ? String(req.body.projectId) : null;
  const projectFilter = { $or: [{ owner: req.user._id }, { collaborators: req.user._id }] };
  if (projectId) projectFilter._id = projectId;

  const projects = await Project.find(projectFilter).sort({ updatedAt: -1 }).limit(10);
  const projectIds = projects.map((p) => p._id);

  const [tasks, updates, userDoc] = await Promise.all([
    Task.find(projectId ? { project: projectId } : { project: { $in: projectIds } })
      .sort({ updatedAt: -1 })
      .limit(40),
    Update.find(projectId ? { project: projectId } : { project: { $in: projectIds } })
      .sort({ createdAt: -1 })
      .limit(15),
    User.findById(req.user._id).select('+githubAccessToken'),
  ]);

  const ghToken = decryptSecret(userDoc?.githubAccessToken);
  const ghHeaders = buildGithubHeaders(ghToken);

  const repoProjects = projects.filter((p) => parseRepoSlug(p.repoUrl)).slice(0, 3);
  const primarySlug = repoProjects[0] ? parseRepoSlug(repoProjects[0].repoUrl) : '';
  const [githubSummaries, primaryRepoCode] = await Promise.all([
    Promise.all(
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
            projectId: p._id.toString(),
            projectName: p.name,
            fullSha: String(c.sha || ''),
            sha: String(c.sha || '').slice(0, 7),
            message: String(c.commit?.message || '').split('\n')[0],
            author: c.author?.login || c.commit?.author?.name || 'unknown',
            date: c.commit?.author?.date ? String(c.commit.author.date).slice(0, 16).replace('T', ' ') : '',
          }));
          let latestFiles = [];
          if (commitChecksOn && commits[0]?.fullSha && p._id.toString() === repoProjects[0]?._id?.toString()) {
            try {
              const detailRes = await fetch(
                `https://api.github.com/repos/${slug}/commits/${encodeURIComponent(commits[0].fullSha)}`,
                { headers: ghHeaders },
              );
              if (detailRes.ok) {
                const detailJson = await detailRes.json().catch(() => null);
                latestFiles = (Array.isArray(detailJson?.files) ? detailJson.files : [])
                  .slice(0, 12)
                  .map((f) => ({
                    filename: String(f.filename || ''),
                    status: String(f.status || 'modified'),
                    additions: Number(f.additions || 0),
                    deletions: Number(f.deletions || 0),
                  }))
                  .filter((f) => f.filename);
              }
            } catch {
              latestFiles = [];
            }
          }
          const pulls = (Array.isArray(pullsRaw) ? pullsRaw : []).map((pr) => ({
            repo: slug,
            number: pr.number,
            title: pr.title,
            author: pr.user?.login || 'unknown',
            state: pr.merged_at ? 'Merged' : pr.state === 'open' ? 'Open' : 'Closed',
          }));
          return { slug, projectId: p._id.toString(), projectName: p.name, commits, latestFiles, pulls };
        } catch {
          return { slug, projectId: p._id.toString(), projectName: p.name, commits: [], latestFiles: [], pulls: [] };
        }
      }),
    ),
    primarySlug ? readRepoContext(primarySlug, ghToken, message).catch(() => null) : Promise.resolve(null),
  ]);

  const allCommits = githubSummaries.flatMap((g) => g.commits);
  const allPulls = githubSummaries.flatMap((g) => g.pulls);

  const contextLines = [
    `User: ${req.user.name} (${req.user.email})`,
    `Projects (${projects.length}):`,
    ...projects.map((p) => {
      const ms = (p.milestones || []).map((m) => `${m.done ? '[x]' : '[ ]'} ${m.label}`).join(', ');
      return `- ${p.name} | Client: ${p.clientName || 'N/A'} | Status: ${p.status} | Repo: ${p.repoUrl || 'none'} | Milestones: ${ms || 'none'}${p.repoSummary ? ` | Codebase summary: ${p.repoSummary}` : ''}`;
    }),
    ...(primaryRepoCode
      ? [
          `Repository codebase (${primaryRepoCode.slug}):`,
          `Language: ${primaryRepoCode.language || 'Unknown'} | Top-level files: ${primaryRepoCode.entries.join(', ') || 'none'}`,
          primaryRepoCode.sourceTree?.length ? `Source files: ${primaryRepoCode.sourceTree.join(', ')}` : '',
          primaryRepoCode.dependencies.length ? `Dependencies: ${primaryRepoCode.dependencies.join(', ')}` : '',
          primaryRepoCode.readmeText ? `README.md:\n${primaryRepoCode.readmeText.slice(0, 1800)}` : '',
          ...(primaryRepoCode.extraDocs || []).map((d) => `${d.name}:\n${d.text.slice(0, 800)}`),
          ...(primaryRepoCode.codeFiles || []).map((f) => `Code file (${f.path}):\n${f.text}`),
        ].filter(Boolean)
      : []),
    `Tasks (${tasks.length}):`,
    ...tasks.map(
      (t) =>
        `- [id:${t._id}] [${t.status}] ${t.title} (Priority: ${t.priority}${t.dueDate ? `, Due: ${t.dueDate.toISOString().slice(0, 10)}` : ''})`,
    ),
    `Recent updates (${updates.length}):`,
    ...updates.map(
      (u) =>
        `- [${u.status}] ${u.title}: ${u.summary || 'No summary'}${u.blockers?.length ? ` | Blockers: ${u.blockers.join('; ')}` : ''}`,
    ),
    `Latest GitHub commits (${allCommits.length}):`,
    ...allCommits.map((c) => `- ${c.repo} (${c.sha}) by ${c.author} at ${c.date}: ${c.message}`),
    ...(githubSummaries[0]?.latestFiles?.length
      ? [
          `Changed files in latest push (${allCommits[0]?.sha || 'HEAD'}):`,
          ...githubSummaries[0].latestFiles.map(
            (f) => `- [${f.status}] ${f.filename} (+${f.additions}/-${f.deletions})`,
          ),
        ]
      : []),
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
        '- "reply": string (1-2 concise sentences; when asked if the user pushed or about commits, clearly state the latest pushed commit SHA/message/time and ask permission before marking any matching open tasks complete; never claim you already marked them complete)\n' +
        '- "blockTypes": array of 0 to 2 widget names to render below your reply, chosen from:\n' +
        '  * "progress" — project progress ring & completion metrics (use for progress/status/overview questions)\n' +
        '  * "tasks" — list of current/overdue tasks (use when asked about tasks, blockers, overdue, or what is in progress)\n' +
        '  * "timeline" — milestones roadmap (use when asked about milestones, phases, or schedule)\n' +
        '  * "features" — task breakdown bar chart by status (use for summaries/workload/stats)\n' +
        '  * "github" — latest commits, who pushed, and pull requests (use when asked about GitHub, commits, pushes, PRs, or who worked on what)\n' +
        '  * [] — empty array for simple greetings or general chat that needs no card\n' +
        (commitChecksOn
          ? '- "suggestedCompletions": optional array (max 5) of open tasks (status NOT "Completed" or "Done") that appear completed based on Latest GitHub commits or PRs above. Each item must be: { "taskId": "<exact id after id:>", "commitSha": "<matching sha>", "reason": "<short 5-12 word reason>" }. Return [] if none match.\n' +
            (!isClientPortal
              ? '- "suggestedClientUpdate": optional object when there are recent GitHub commits / changed files and the user asks about pushes, commits, file changes, or updating the client (otherwise null). Keys: { "title": "<client-friendly update title, max 70 chars>", "summary": "<1-2 plain-English sentences explaining what shipped for the client>", "completed": ["<1-4 client-friendly bullet points based on the pushed commits & changed files>"], "inProgress": ["<0-2 in-progress items>"] }. When returning this object, mention the detected push & changed files in "reply" and ask permission to create a draft client update.\n\n'
              : '\n')
          : '\n') +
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

  if (commitChecksOn && allCommits.length > 0) {
    const openTasks = tasks.filter((t) => t.status !== 'Done' && t.status !== 'Completed');
    const openById = new Map(openTasks.map((t) => [t._id.toString(), t]));
    const commitsBySha = new Map(allCommits.map((c) => [String(c.sha || '').toLowerCase(), c]));
    const suggestions = [];
    const seenTaskIds = new Set();

    const aiSuggestions = Array.isArray(parsed?.suggestedCompletions) ? parsed.suggestedCompletions : [];
    for (const item of aiSuggestions.slice(0, 5)) {
      const tid = String(item?.taskId || '').trim();
      const taskDoc = openById.get(tid);
      if (!taskDoc || seenTaskIds.has(tid)) continue;
      seenTaskIds.add(tid);
      const shaKey = String(item?.commitSha || '').trim().toLowerCase();
      const commit = commitsBySha.get(shaKey) || allCommits[0];
      suggestions.push({
        taskId: tid,
        projectId: taskDoc.project?.toString?.() || '',
        title: taskDoc.title,
        status: taskDoc.status,
        commitSha: commit?.sha || String(item?.commitSha || ''),
        commitMessage: commit?.message || '',
        commitDate: commit?.date || '',
        reason: String(item?.reason || 'Matches recent pushed commit.').slice(0, 140),
      });
    }

    // Lightweight keyword fallback when user asks about pushes/commits and AI returned no structured matches
    if (suggestions.length === 0 && /\b(push|pushed|commit|commits|check.*task|sync|done|complete|pr|merged)\b/i.test(message)) {
      const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'add', 'fix', 'update', 'create', 'make', 'use']);
      const tokenize = (str) =>
        String(str || '')
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4 && !stop.has(w));
      for (const taskDoc of openTasks) {
        if (suggestions.length >= 4) break;
        const taskWords = new Set(tokenize(taskDoc.title));
        if (!taskWords.size) continue;
        for (const c of allCommits.slice(0, 6)) {
          const commitWords = tokenize(c.message);
          const overlap = commitWords.filter((w) => taskWords.has(w));
          if (overlap.length >= 2) {
            const tid = taskDoc._id.toString();
            if (!seenTaskIds.has(tid)) {
              seenTaskIds.add(tid);
              suggestions.push({
                taskId: tid,
                projectId: taskDoc.project?.toString?.() || '',
                title: taskDoc.title,
                status: taskDoc.status,
                commitSha: c.sha,
                commitMessage: c.message,
                commitDate: c.date,
                reason: `Commit "${c.sha}" mentions: ${overlap.slice(0, 3).join(', ')}`,
              });
            }
            break;
          }
        }
      }
    }

    if (suggestions.length > 0) {
      blocks.push({
        type: 'task_confirmations',
        title: 'Mark completed from recent commits?',
        items: suggestions,
      });
    }

    const wantsPushOrUpdate = /\b(push|pushed|commit|commits|file|changed|draft|update|client|ship|shipped)\b/i.test(message);
    const targetSummary = githubSummaries.find((g) => g.commits.length > 0) || null;
    const headCommit = targetSummary?.commits?.[0] || allCommits[0];
    const rawUpdate = !isClientPortal && parsed?.suggestedClientUpdate && typeof parsed.suggestedClientUpdate === 'object'
      ? parsed.suggestedClientUpdate
      : null;

    if (!isClientPortal && headCommit && (rawUpdate || wantsPushOrUpdate)) {
      const targetProj =
        projects.find((p) => p._id.toString() === (targetSummary?.projectId || headCommit.projectId)) || primaryProject;
      if (targetProj) {
        const filesChanged = (targetSummary?.latestFiles || []).slice(0, 8);
        const completedBullets = Array.isArray(rawUpdate?.completed) && rawUpdate.completed.filter(Boolean).length
          ? rawUpdate.completed.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 5)
          : [
              headCommit.message,
              ...(filesChanged.length
                ? [`Updated ${filesChanged.length} file${filesChanged.length === 1 ? '' : 's'} (${filesChanged.slice(0, 3).map((f) => f.filename.split('/').pop()).join(', ')})`]
                : []),
            ];
        const inProgBullets = Array.isArray(rawUpdate?.inProgress) && rawUpdate.inProgress.filter(Boolean).length
          ? rawUpdate.inProgress.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 4)
          : tasks
              .filter((t) => t.project?.toString() === targetProj._id.toString() && t.status === 'In progress')
              .slice(0, 2)
              .map((t) => t.title);

        blocks.push({
          type: 'update_draft_proposal',
          title: 'Create a client update draft from this push?',
          projectId: targetProj._id.toString(),
          projectName: targetProj.name,
          clientName: targetProj.clientName || '',
          commitSha: headCommit.sha,
          commitMessage: headCommit.message,
          commitDate: headCommit.date || '',
          filesChanged,
          draft: {
            title: String(rawUpdate?.title || `Progress update: ${headCommit.message}`).trim().slice(0, 90),
            summary: String(
              rawUpdate?.summary ||
                `We pushed new updates (${headCommit.sha}) to ${targetProj.name}${
                  filesChanged.length ? ` touching ${filesChanged.length} file${filesChanged.length === 1 ? '' : 's'}` : ''
                }.`,
            )
              .trim()
              .slice(0, 400),
            completed: completedBullets,
            inProgress: inProgBullets,
            blockers: [],
          },
        });
      }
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

  res.json({ reply, blocks, model, sources, byok, aiRemaining: remaining, aiLimit: limit });
});

export const draftTask = asyncHandler(async (req, res) => {
  const prompt = String(req.body.prompt || '').trim();
  if (!prompt) throw new AppError('Prompt is required.', 400);
  if (req.user.aiModules?.taskDrafting === false) {
    throw new AppError('AI Task Drafting is turned off in Settings → AI & GitHub. Toggle it on anytime.', 403);
  }
  const { apiKey, byok, limit, remaining } = await resolveGroqAccess(req.user);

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
    byok,
    aiRemaining: remaining,
    aiLimit: limit,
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

export const draftAgentPrompt = asyncHandler(async (req, res) => {
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();
  if (!title && !description) {
    throw new AppError('Add a task title or description first so AI can generate a coding prompt.', 400);
  }
  if (req.user.aiModules?.taskDrafting === false) {
    throw new AppError('AI Task Drafting is turned off in Settings → AI & GitHub. Toggle it on anytime.', 403);
  }

  const { apiKey, byok, limit, remaining } = await resolveGroqAccess(req.user);

  let projectContext = '';
  const projectId = String(req.body.projectId || '').trim();
  if (projectId) {
    const project = await Project.findOne({
      _id: projectId,
      $or: [{ owner: req.user._id }, { collaborators: req.user._id }],
    })
      .select('name description repoUrl repoSummary')
      .lean()
      .catch(() => null);
    if (project) {
      projectContext = [
        `Project: ${project.name}`,
        project.description ? `Project overview: ${project.description}` : '',
        project.repoSummary ? `Repo summary: ${project.repoSummary}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }
  }
  if (!projectContext && req.body.projectName) {
    projectContext = `Project: ${String(req.body.projectName).trim()}`;
  }

  const milestoneLabel = String(req.body.milestoneLabel || '').trim();
  const priority = String(req.body.priority || '').trim();

  const messages = [
    {
      role: 'system',
      content:
        'You write crisp, ready-to-paste prompts for an AI coding agent (such as Cursor, Claude Code, Copilot, or Antigravity).\n' +
        'Return ONLY the plain-text prompt (no markdown code fences around the whole output, no preamble).\n' +
        'Structure it concisely with:\n' +
        '1. Clear imperative goal\n' +
        '2. Concrete implementation requirements (bullets)\n' +
        '3. Constraints (keep changes minimal, preserve existing behavior, validate inputs/edge cases)\n' +
        '4. Verification / "Done when:" checklist',
    },
    {
      role: 'user',
      content: [
        projectContext,
        milestoneLabel ? `Milestone: ${milestoneLabel}` : '',
        priority ? `Priority: ${priority}` : '',
        title ? `Task title: ${title}` : '',
        description ? `Task description:\n${description}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    },
  ];

  const { model, content } = await runGroqWithFallback(apiKey, messages, { temperature: 0.25 });
  const generated = String(content || '').trim();
  if (!generated) {
    throw new AppError('AI returned an empty prompt. Please try again.', 502);
  }

  res.json({
    prompt: generated,
    model,
    byok,
    aiRemaining: remaining,
    aiLimit: limit,
  });
});

export const draftTasks = asyncHandler(async (req, res) => {
  const projectId = String(req.body.projectId || '').trim();
  const milestoneLabel = String(req.body.milestoneLabel || '').trim();
  const projectName = String(req.body.projectName || '').trim();
  const projectDescription = String(req.body.projectDescription || '').trim();
  const prompt = String(req.body.prompt || '').trim();
  const forMilestones = req.body.kind === 'milestones';
  const clientExisting = Array.isArray(req.body.existingTitles)
    ? req.body.existingTitles.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 25)
    : [];

  if (!forMilestones && !milestoneLabel && !prompt) {
    throw new AppError('Milestone name or prompt is required.', 400);
  }
  if (req.params?.token && req.user.aiModules?.clientPortalAi === false) {
    throw new AppError('Client Portal AI is currently paused by the project owner to save AI tokens.', 403);
  }
  if (!req.params?.token && req.user.aiModules?.taskDrafting === false) {
    throw new AppError('AI Task Drafting is turned off in Settings → AI & GitHub. Toggle it on anytime.', 403);
  }
  const { apiKey, byok, limit, remaining } = await resolveGroqAccess(req.user);

  let project = null;
  let allProjectTasks = [];
  let repoContext = null;
  let filesRead = [];

  if (projectId) {
    project = await Project.findOne({ _id: projectId, owner: req.user._id }).lean().catch(() => null);
    if (project) {
      allProjectTasks = await Task.find({ project: project._id }).select('title status').limit(40).lean();
      const slug = parseRepoSlug(project.repoUrl);
      if (slug) {
        const userWithGh = await User.findById(req.user._id).select('+githubAccessToken');
        const ghToken = decryptSecret(userWithGh?.githubAccessToken);
        try {
          repoContext = await readRepoContext(slug, ghToken, `${milestoneLabel} ${prompt}`);
          filesRead = [
            ...(repoContext.readmeText ? ['README.md'] : []),
            ...(repoContext.dependencies?.length ? ['package.json'] : []),
            ...(repoContext.codeFiles || []).map((f) => f.path),
          ];
        } catch {
          repoContext = null;
        }
      }
    }
  }

  const existingSet = new Set([
    ...clientExisting,
    ...allProjectTasks.map((t) => String(t.title || '').trim()).filter(Boolean),
  ]);
  const existingTitles = Array.from(existingSet).slice(0, 35);
  const allMilestones = Array.isArray(project?.milestones)
    ? project.milestones.map((m) => `${m.done ? '[done]' : '[open]'} ${m.label}`)
    : [];

  const codeSnippets = (repoContext?.codeFiles || [])
    .map((f) => `--- ${f.path} ---\n${f.text.slice(0, 1200)}`)
    .join('\n\n');

  const contextBlock = [
    `Project: ${project?.name || projectName || 'Software project'}`,
    (project?.description || projectDescription) ? `Description: ${project?.description || projectDescription}` : '',
    project?.repoSummary ? `Architecture summary: ${project.repoSummary}` : '',
    allMilestones.length ? `All project milestones: ${allMilestones.join(' | ')}` : '',
    milestoneLabel ? `Target milestone to plan now: ${milestoneLabel}` : '',
    repoContext?.language ? `Primary language: ${repoContext.language}` : '',
    repoContext?.dependencies?.length ? `Key dependencies: ${repoContext.dependencies.slice(0, 14).join(', ')}` : '',
    repoContext?.sourceTree?.length ? `Repository files:\n${repoContext.sourceTree.slice(0, 35).join(', ')}` : '',
    repoContext?.readmeText ? `README excerpt:\n${repoContext.readmeText.slice(0, 900)}` : '',
    codeSnippets ? `Relevant source files:\n${codeSnippets}` : '',
    existingTitles.length ? `Existing ${forMilestones ? 'milestones' : 'tasks'} (do not duplicate): ${existingTitles.join('; ')}` : '',
    prompt ? `Developer notes / focus:\n${prompt}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const messages = [
    {
      role: 'system',
      content: forMilestones
        ? 'You are a senior software engineer planning the delivery roadmap for a project in Tusk.\n' +
          'Use the project description, repository files, dependencies and existing work provided to suggest 4 to 6 sequential milestone phases that take the project from its current state to delivery.\n' +
          'Return ONLY a JSON object: { "reason": "1 concise sentence explaining what you saw and why these phases fit", "titles": ["Milestone 1", "Milestone 2", ...] }\n' +
          'Rules: each title must be a short phase name (max 50 chars, e.g. "Auth & user accounts"), ordered by when it should happen, specific to this project, and never duplicate existing milestones.'
        :
        'You are a senior software engineer planning concrete tasks for a specific milestone in Tusk.\n' +
        'Use the actual repository files, dependencies, architecture, and existing tasks provided to suggest 4 to 6 specific, realistic next engineering tasks for the target milestone.\n' +
        'Return ONLY a JSON object: { "reason": "1 concise sentence explaining what you saw in the project/codebase and why these tasks fit", "titles": ["Task 1", "Task 2", ...] }\n' +
        'Rules: each title must be concise (max 75 chars), imperative, specific to this project/stack (reference real modules/features where helpful), and never duplicate existing tasks.',
    },
    { role: 'user', content: contextBlock },
  ];

  const { model, content } = await runGroqWithFallback(apiKey, messages, {
    temperature: 0.3,
    max_tokens: 800,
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

  const reason = String(parsed?.reason || '').trim();

  res.json({ model, titles, reason, filesRead, byok, aiRemaining: remaining, aiLimit: limit });
});

export const analyzeRepo = asyncHandler(async (req, res) => {
  const slug = parseRepoSlug(req.body.repoUrl);
  if (!slug) {
    throw new AppError('Enter a valid GitHub repository (owner/repo or URL) first.', 400);
  }
  if (req.user.aiModules?.repoAnalysis === false) {
    throw new AppError('AI Codebase Analysis is turned off in Settings → AI & GitHub. Toggle it on anytime.', 403);
  }

  const { apiKey, byok, limit, remaining } = await resolveGroqAccess(req.user);
  const userDoc = await User.findById(req.user._id).select('+githubAccessToken');
  const ghToken = decryptSecret(userDoc?.githubAccessToken);
  const repo = await readRepoContext(slug, ghToken);

  const repoBrief = [
    `Repository: ${repo.slug}`,
    `GitHub description: ${repo.description || 'None'}`,
    `Primary language: ${repo.language || 'Unknown'}`,
    repo.topics.length ? `Topics: ${repo.topics.join(', ')}` : '',
    `Top-level files & folders: ${repo.entries.join(', ') || 'None'}`,
    repo.sourceTree?.length ? `Source file map: ${repo.sourceTree.join(', ')}` : '',
    repo.dependencies.length ? `Dependencies: ${repo.dependencies.join(', ')}` : '',
    repo.readmeText ? `README.md:\n${repo.readmeText}` : 'README.md: Not present',
    ...(repo.extraDocs || []).map((d) => `${d.name}:\n${d.text}`),
    ...(repo.codeFiles || []).map((f) => `Key source file (${f.path}):\n${f.text}`),
  ]
    .filter(Boolean)
    .join('\n');

  const messages = [
    {
      role: 'system',
      content:
        'You analyze a GitHub repository (README, folder structure, dependencies, and key source files) to set up a project in Tusk.\n' +
        'Return ONLY a JSON object with exact keys:\n' +
        '- "name": string (clean human-readable project name)\n' +
        '- "category": one of "Web app" | "Mobile app" | "API / Backend" | "Design system" | "Desktop app" | "Internal tool"\n' +
        '- "description": string (1-2 concise client-friendly sentences describing what the project builds)\n' +
        '- "systemAbout": string (2 clear sentences starting with "This system is..." explaining what the system does and who it is for)\n' +
        '- "architecture": string (1 crisp sentence summarizing frontend, backend, database, and integrations detected in the code)\n' +
        '- "keyFeatures": array of 3 to 5 short bullet strings naming concrete features/modules actually found in the repo\n' +
        '- "repoSummary": string (1-2 technical sentences summarizing stack & architecture)\n' +
        '- "milestones": array of 4 to 6 short milestone phase titles (2-5 words each, concise, no long parentheses)',
    },
    { role: 'user', content: repoBrief },
  ];

  const { model, content } = await runGroqWithFallback(apiKey, messages, {
    temperature: 0.3,
    max_tokens: 1100,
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
    throw new AppError('AI could not analyze this repository. Please try again.', 502);
  }

  const validCategories = ['Web app', 'Mobile app', 'API / Backend', 'Design system', 'Desktop app', 'Internal tool'];
  const milestones = (Array.isArray(parsed.milestones) ? parsed.milestones : [])
    .map((m) => String(m || '').replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 8);

  const filesRead = [
    ...(repo.readmeText ? ['README.md'] : []),
    ...(repo.extraDocs || []).map((d) => d.name),
    ...(repo.dependencies.length ? ['package.json'] : []),
    ...(repo.codeFiles || []).map((f) => f.path),
  ];
  const stack = [
    ...(repo.language ? [repo.language] : []),
    ...repo.dependencies.slice(0, 6),
  ];

  const keyFeatures = (Array.isArray(parsed.keyFeatures) ? parsed.keyFeatures : [])
    .map((f) => String(f || '').replace(/^[-*•\d.)\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 6);

  res.json({
    model,
    byok,
    aiRemaining: remaining,
    aiLimit: limit,
    hasReadme: Boolean(repo.readmeText),
    filesRead,
    stack,
    analysis: {
      repo: repo.slug,
      name: String(parsed.name || repo.name).trim().slice(0, 80),
      category: validCategories.includes(parsed.category) ? parsed.category : 'Web app',
      description: String(parsed.description || repo.description || '').trim(),
      systemAbout: String(parsed.systemAbout || parsed.description || '').trim(),
      architecture: String(parsed.architecture || parsed.repoSummary || '').trim(),
      keyFeatures,
      repoSummary: String(parsed.repoSummary || parsed.architecture || '').trim(),
      milestones,
    },
  });
});
