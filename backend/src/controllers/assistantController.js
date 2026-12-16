import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';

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

async function callGroq(apiKey, model, messages) {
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
      messages,
    }),
  });
  const data = await groqRes.json().catch(() => null);
  return { ok: groqRes.ok, status: groqRes.status, data };
}

export const chat = asyncHandler(async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new AppError('GROQ_API_KEY is missing. Add it to backend/.env.', 503);
  }

  const message = String(req.body.message || '').trim();
  if (!message) throw new AppError('Message is required.', 400);

  const projectId = req.body.projectId ? String(req.body.projectId) : null;
  const projectFilter = { owner: req.user._id };
  if (projectId) projectFilter._id = projectId;

  const projects = await Project.find(projectFilter).sort({ updatedAt: -1 }).limit(10);
  const projectIds = projects.map((p) => p._id);

  const [tasks, updates] = await Promise.all([
    Task.find({ owner: req.user._id, ...(projectId ? { project: projectId } : { project: { $in: projectIds } }) })
      .sort({ updatedAt: -1 })
      .limit(40),
    Update.find({ owner: req.user._id, ...(projectId ? { project: projectId } : { project: { $in: projectIds } }) })
      .sort({ createdAt: -1 })
      .limit(15),
  ]);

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
        'You are Tusk Assistant, a concise project management assistant for developers. Answer using ONLY the workspace data below when asked about projects, tasks, milestones, or updates. If something is missing or empty, say so clearly and briefly.\n\n' +
        contextLines,
    },
    ...history,
    { role: 'user', content: message },
  ];

  let model = cachedModel || process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
  let result = await callGroq(apiKey, model, payloadMessages);

  const errCode = result.data?.error?.code || '';
  const errMsg = result.data?.error?.message || '';
  if (!result.ok && (result.status === 404 || errCode === 'model_not_found' || /does not exist|do not have access/i.test(errMsg))) {
    const fallbackModel = await pickAvailableModel(apiKey);
    if (fallbackModel && fallbackModel !== model) {
      model = fallbackModel;
      cachedModel = fallbackModel;
      result = await callGroq(apiKey, model, payloadMessages);
    }
  }

  if (!result.ok) {
    throw new AppError(result.data?.error?.message || `Groq API error (${result.status}).`, 502);
  }

  const reply = result.data?.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new AppError('Groq returned an empty response.', 502);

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
  if (updates.length) {
    sources.push({ kind: 'Update', label: updates[0].title, meta: 'Latest' });
  }

  res.json({ reply, model, sources });
});
