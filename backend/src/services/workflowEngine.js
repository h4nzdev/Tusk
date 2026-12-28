import jexl from 'jexl';
import { Workflow } from '../models/Workflow.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Update } from '../models/Update.js';
import { Message } from '../models/Message.js';
import { User } from '../models/User.js';
import { decryptSecret } from '../utils/secret.js';
import { notifyClientUpdate, sendCustomEmail, sendEmail } from '../utils/mailer.js';
import { emitToProject, notifyProjectTeam } from '../utils/socket.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const PROVIDER_ENDPOINTS = {
  groq: GROQ_URL,
  openai: 'https://api.openai.com/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  anthropic: 'https://api.anthropic.com/v1/messages',
};

let resumeSchedulerFn = null;

export function registerWorkflowResumeScheduler(fn) {
  resumeSchedulerFn = fn;
}

export function getByPath(obj, path) {
  return String(path || '')
    .split('.')
    .reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
}

export function interpolateTemplate(template, ctx = {}) {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key) => {
    const val = getByPath(ctx, key);
    if (val === undefined || val === null) return '';
    return typeof val === 'object' ? JSON.stringify(val) : String(val);
  });
}

export function parseDelayMs(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return 60_000;
  const match = raw.match(/(\d+(?:\.\d+)?)\s*(ms|s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)?/);
  if (!match) return 60_000;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return 60_000;
  const unit = match[2] || 'm';
  if (unit === 'ms') return Math.min(amount, 7 * 86_400_000);
  if (unit.startsWith('s')) return Math.min(Math.round(amount * 1000), 7 * 86_400_000);
  if (unit.startsWith('h')) return Math.min(Math.round(amount * 3_600_000), 7 * 86_400_000);
  if (unit.startsWith('d')) return Math.min(Math.round(amount * 86_400_000), 7 * 86_400_000);
  return Math.min(Math.round(amount * 60_000), 7 * 86_400_000);
}

export async function evaluateCondition(expression, ctx = {}) {
  const expr = String(expression || '').trim();
  if (!expr) return true;
  const evalCtx = {
    ...ctx,
    priority: ctx.task?.priority ?? ctx.priority ?? '',
    status: ctx.task?.status ?? ctx.status ?? '',
    branch: ctx.branch ?? '',
    urgency: ctx.ai?.urgency ?? ctx.urgency ?? 'normal',
    senderRole: ctx.message?.senderRole ?? '',
  };
  const result = await jexl.eval(expr, evalCtx);
  return Boolean(result);
}

async function callAiNode(node, ctx, ownerId) {
  const isCustom = node.apiMode === 'custom';
  let apiKey = '';
  let provider = (node.apiProvider || 'Groq').toLowerCase();
  let model = node.apiModel || process.env.GROQ_MODEL || 'llama-3.1-8b-instant';
  let endpoint = String(node.apiEndpoint || '').trim();

  if (isCustom) {
    apiKey = decryptSecret(node.apiKeyEncrypted);
  } else {
    provider = 'groq';
    const owner = ownerId ? await User.findById(ownerId).select('+groqApiKey') : null;
    apiKey = decryptSecret(owner?.groqApiKey) || process.env.GROQ_API_KEY || '';
  }

  if (!apiKey) {
    return {
      aiUsed: false,
      summary: ctx.message?.text || ctx.commits?.[0]?.message || ctx.task?.title || 'Workflow event analyzed (no AI key configured).',
      urgency: /urgent|asap|critical|broken|down/i.test(JSON.stringify(ctx)) ? 'high' : 'normal',
      completedTasks: [],
      updateTitle: `Update: ${ctx.project?.name || 'Project'}`,
    };
  }

  const instruction = node.config || 'Analyze the trigger data and summarize next steps.';
  const systemPrompt =
    'You are a workflow automation AI step. Return ONLY a JSON object with keys: ' +
    '"summary" (1-2 concise sentences), "urgency" ("low"|"normal"|"high"), ' +
    '"updateTitle" (max 70 chars), "completed" (array of 0-4 short bullets), ' +
    '"completedTaskIds" (array of matching open task IDs if clearly finished, else []).';

  const userPayload = JSON.stringify({
    instruction,
    project: ctx.project?.name || '',
    trigger: ctx.triggerType,
    branch: ctx.branch || '',
    commits: (ctx.commits || []).slice(0, 8),
    task: ctx.task || null,
    message: ctx.message || null,
    openTasks: (ctx.openTasks || []).slice(0, 20),
  });

  if (provider === 'anthropic') {
    const url = endpoint || PROVIDER_ENDPOINTS.anthropic;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: model || 'claude-3-5-haiku-latest',
        max_tokens: 500,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPayload }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic API failed (${res.status})`);
    const data = await res.json();
    const raw = data?.content?.[0]?.text || '';
    const match = raw.match(/\{[\s\S]*\}/);
    const parsed = match ? JSON.parse(match[0]) : { summary: raw.slice(0, 300) };
    return { aiUsed: true, ...parsed };
  }

  const url = endpoint || PROVIDER_ENDPOINTS[provider] || GROQ_URL;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      max_tokens: 550,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPayload },
      ],
    }),
  });
  if (!res.ok) throw new Error(`AI provider (${provider}) failed (${res.status})`);
  const data = await res.json();
  const raw = data?.choices?.[0]?.message?.content?.trim() || '{}';
  let parsed = {};
  try {
    parsed = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    parsed = match ? JSON.parse(match[0]) : { summary: raw.slice(0, 300) };
  }
  return { aiUsed: true, ...parsed };
}

async function postWebhookWithRetry(url, headers, body, maxAttempts = 3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      if (res.ok) return { status: res.status };
      if (res.status < 500) {
        throw new Error(`Webhook returned HTTP ${res.status}`);
      }
      lastErr = new Error(`Webhook returned HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, attempt * 400));
    }
  }
  throw lastErr || new Error('Webhook delivery failed');
}

function triggerMatchesNode(node, triggerType, payload = {}) {
  if (triggerType === 'manual') return true;
  if (node.type !== triggerType) return false;
  const cfg = String(node.config || '').trim();
  if (!cfg) return true;
  if (node.type === 'github_push' || node.type === 'pr_merged') {
    if (!payload.branch) return true;
    return cfg.toLowerCase() === String(payload.branch).toLowerCase();
  }
  if (node.type === 'task_changed') {
    if (!payload.task?.status) return true;
    return cfg.toLowerCase() === String(payload.task.status).toLowerCase();
  }
  return true;
}

export async function executeWorkflow({
  workflow,
  triggerType = 'manual',
  project = null,
  payload = {},
  startNodeIds = null,
  existingRun = null,
  skipDelays = false,
}) {
  const nodes = Array.isArray(workflow.nodes) ? workflow.nodes : [];
  const edges = Array.isArray(workflow.edges) ? workflow.edges : [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  let resolvedProject = project;
  if (!resolvedProject && workflow.project) {
    resolvedProject = await Project.findById(workflow.project);
  }

  let openTasks = [];
  if (resolvedProject) {
    const tasks = await Task.find({ project: resolvedProject._id }).lean();
    openTasks = tasks
      .filter((t) => t.status !== 'Completed' && t.status !== 'Done')
      .map((t) => ({ id: t._id.toString(), title: t.title, status: t.status, priority: t.priority }));
  }

  const ctx = existingRun?.context
    ? { ...existingRun.context }
    : {
        triggerType,
        workflowName: workflow.name,
        project: resolvedProject
          ? {
              id: resolvedProject._id.toString(),
              name: resolvedProject.name,
              clientName: resolvedProject.clientName || '',
              clientEmail: resolvedProject.clientEmail || '',
            }
          : null,
        openTasks,
        ...payload,
      };

  const run =
    existingRun ||
    (await WorkflowRun.create({
      workflow: workflow._id,
      owner: workflow.owner,
      project: resolvedProject?._id || workflow.project || null,
      triggerType,
      status: 'running',
      steps: [],
      context: ctx,
      startedAt: new Date(),
    }));

  const incoming = new Set(edges.map((e) => e.to));
  let queue = Array.isArray(startNodeIds) && startNodeIds.length
    ? [...startNodeIds]
    : nodes.filter((n) => !incoming.has(n.id)).map((n) => n.id);
  if (!queue.length && nodes.length) queue = [nodes[0].id];

  const visited = new Set((run.steps || []).filter((s) => s.status === 'completed').map((s) => s.nodeId));
  let pausedForDelay = false;
  let failedError = '';

  while (queue.length > 0) {
    const nodeId = queue.shift();
    if (visited.has(nodeId)) continue;
    const node = nodeMap.get(nodeId);
    if (!node) continue;
    visited.add(nodeId);

    const startedAt = new Date();
    const nextIds = edges.filter((e) => e.from === nodeId).map((e) => e.to);

    try {
      let outputSummary = '';
      let continueBranch = true;

      if (['github_push', 'pr_merged', 'task_changed', 'client_msg', 'schedule'].includes(node.type)) {
        if (!triggerMatchesNode(node, triggerType, ctx)) {
          run.steps.push({
            nodeId,
            type: node.type,
            label: node.label,
            status: 'skipped',
            outputSummary: `Filter did not match (${node.config || 'default'})`,
            startedAt,
            finishedAt: new Date(),
          });
          continue;
        }
        outputSummary = `Triggered by ${triggerType}`;
      } else if (node.type === 'if_condition') {
        const passed = await evaluateCondition(node.config, ctx);
        continueBranch = passed;
        outputSummary = passed ? `Condition true: ${node.config}` : `Condition false: ${node.config}`;
      } else if (node.type === 'ai_analyze') {
        const ai = await callAiNode(node, ctx, workflow.owner);
        ctx.ai = ai;
        ctx.urgency = ai.urgency || ctx.urgency || 'normal';
        outputSummary = ai.summary ? String(ai.summary).slice(0, 160) : 'AI analysis completed';
      } else if (node.type === 'delay') {
        const delayMs = parseDelayMs(node.config);
        if (!skipDelays && nextIds.length > 0 && typeof resumeSchedulerFn === 'function') {
          run.steps.push({
            nodeId,
            type: node.type,
            label: node.label,
            status: 'waiting',
            outputSummary: `Waiting ${node.config || `${Math.round(delayMs / 1000)}s`} before continuing`,
            startedAt,
            finishedAt: new Date(),
          });
          run.status = 'waiting';
          run.context = ctx;
          run.summary = `Paused at delay (${node.config || `${Math.round(delayMs / 1000)}s`})`;
          await run.save();
          await resumeSchedulerFn({
            runId: run._id.toString(),
            workflowId: workflow._id.toString(),
            nextNodeIds: nextIds,
            delayMs,
          });
          pausedForDelay = true;
          break;
        }
        outputSummary = `Delay (${node.config || '0s'}) bypassed in immediate test`;
      } else if (node.type === 'complete_task') {
        const targetStatus = ['To do', 'In progress', 'In review', 'Completed'].includes(node.config)
          ? node.config
          : 'Completed';
        const idsToUpdate = new Set();
        if (Array.isArray(ctx.ai?.completedTaskIds)) {
          for (const id of ctx.ai.completedTaskIds) idsToUpdate.add(String(id));
        }
        if (ctx.task?.id) idsToUpdate.add(String(ctx.task.id));
        const updatedDocs = [];
        for (const tid of idsToUpdate) {
          const doc = await Task.findById(tid);
          if (!doc) continue;
          doc.status = targetStatus;
          await doc.save();
          updatedDocs.push(doc);
        }
        if (updatedDocs.length && resolvedProject) {
          emitToProject(resolvedProject._id, 'project:tasks', {
            action: 'upsert',
            projectId: resolvedProject._id.toString(),
            tasks: updatedDocs,
          });
        }
        outputSummary = updatedDocs.length
          ? `Updated ${updatedDocs.length} task(s) → ${targetStatus}`
          : 'No matching tasks to update';
      } else if (node.type === 'client_update') {
        if (!resolvedProject) {
          outputSummary = 'Skipped: no project scoped to workflow';
        } else {
          const isPublish = /publish/i.test(node.config || '');
          const status = isPublish ? 'Published' : 'Draft';
          const title = String(ctx.ai?.updateTitle || `Workflow update · ${resolvedProject.name}`).slice(0, 100);
          const summary = String(ctx.ai?.summary || `Automated update from "${workflow.name}".`).slice(0, 500);
          const completed = Array.isArray(ctx.ai?.completed) && ctx.ai.completed.length
            ? ctx.ai.completed.slice(0, 5)
            : (ctx.commits || []).slice(0, 4).map((c) => c.message).filter(Boolean);
          const created = await Update.create({
            project: resolvedProject._id,
            owner: resolvedProject.owner,
            title,
            summary,
            completed,
            inProgress: [],
            blockers: [],
            status,
          });
          ctx.update = { id: created._id.toString(), title: created.title, status: created.status };
          emitToProject(resolvedProject._id, 'project:update', {
            projectId: resolvedProject._id.toString(),
            update: created,
          });
          if (status === 'Published' && resolvedProject.clientEmail) {
            notifyClientUpdate({
              to: resolvedProject.clientEmail,
              clientName: resolvedProject.clientName,
              project: resolvedProject,
              update: created,
            });
          }
          outputSummary = `${status} update created: ${created.title}`;
        }
      } else if (node.type === 'send_email') {
        const owner = await User.findById(workflow.owner);
        const rawRecipient = String(node.config || '').trim();
        const to = rawRecipient.includes('@')
          ? rawRecipient
          : resolvedProject?.clientEmail || owner?.email || '';
        const subject = `[${resolvedProject?.name || 'Tusk'}] ${ctx.ai?.updateTitle || workflow.name}`;
        const text = ctx.ai?.summary || ctx.message?.text || `Automation "${workflow.name}" ran successfully.`;
        const html = `<p>${text}</p>`;
        const mailRes =
          node.apiMode === 'custom'
            ? await sendCustomEmail({
                provider: node.apiProvider || 'Resend',
                apiKey: decryptSecret(node.apiKeyEncrypted),
                from: node.apiEndpoint || '',
                to,
                subject,
                html,
                text,
              })
            : await sendEmail({ to, subject, html, text });
        outputSummary = mailRes.sent
          ? `Sent email to ${to} (${mailRes.provider})`
          : `Email preview/skipped (${mailRes.reason || mailRes.provider || 'no provider'})`;
      } else if (node.type === 'post_chat') {
        if (!resolvedProject) {
          outputSummary = 'Skipped: no project scoped to workflow';
        } else {
          const text =
            interpolateTemplate(node.config || 'Automation "{{workflowName}}" completed.', ctx).trim() ||
            `Automation "${workflow.name}" ran.`;
          const msg = await Message.create({
            project: resolvedProject._id,
            senderRole: 'developer',
            senderName: 'Tusk Automation',
            text,
          });
          emitToProject(resolvedProject._id, 'project:message', {
            projectId: resolvedProject._id.toString(),
            message: msg,
          });
          outputSummary = `Posted chat message: ${text.slice(0, 80)}`;
        }
      } else if (node.type === 'team_alert') {
        if (!resolvedProject) {
          outputSummary = 'Skipped: no project scoped to workflow';
        } else {
          const tone = /high|urgent/i.test(node.config || ctx.urgency || '') ? 'orange' : 'blue';
          const body = ctx.ai?.summary || ctx.message?.text || `Workflow "${workflow.name}" triggered.`;
          await notifyProjectTeam(resolvedProject, {
            type: 'update',
            tone,
            title: `${workflow.name} · ${resolvedProject.name}`,
            body: String(body).slice(0, 200),
            href: `/projects/${resolvedProject._id}`,
          });
          outputSummary = `Alerted project team (${tone})`;
        }
      } else if (node.type === 'http_webhook') {
        const targetUrl = String(node.config || '').trim();
        if (!/^https?:\/\//i.test(targetUrl)) {
          throw new Error('Webhook URL must start with http:// or https://');
        }
        const headers = { 'Content-Type': 'application/json', 'User-Agent': 'Tusk-Workflow/1.0' };
        if (node.apiMode === 'custom') {
          const secretVal = decryptSecret(node.apiKeyEncrypted);
          if (secretVal) {
            const headerName = String(node.apiEndpoint || 'Authorization').trim() || 'Authorization';
            headers[headerName] = secretVal;
          }
        }
        const summaryText = ctx.ai?.summary || ctx.message?.text || `Tusk workflow "${workflow.name}" triggered.`;
        const body = {
          content: summaryText,
          text: summaryText,
          workflow: workflow.name,
          trigger: triggerType,
          project: ctx.project?.name || '',
          urgency: ctx.urgency || 'normal',
        };
        const res = await postWebhookWithRetry(targetUrl, headers, body);
        outputSummary = `POST ${targetUrl.slice(0, 48)} → HTTP ${res.status}`;
      }

      run.steps.push({
        nodeId,
        type: node.type,
        label: node.label,
        status: continueBranch ? 'completed' : 'skipped',
        outputSummary,
        startedAt,
        finishedAt: new Date(),
      });

      if (continueBranch) {
        for (const nextId of nextIds) queue.push(nextId);
      }
    } catch (err) {
      failedError = err.message || 'Node execution failed';
      run.steps.push({
        nodeId,
        type: node.type,
        label: node.label,
        status: 'failed',
        error: failedError,
        startedAt,
        finishedAt: new Date(),
      });
      break;
    }
  }

  if (!pausedForDelay) {
    run.status = failedError ? 'failed' : 'completed';
    run.error = failedError;
    run.context = ctx;
    run.finishedAt = new Date();
    const doneCount = run.steps.filter((s) => s.status === 'completed').length;
    run.summary = failedError
      ? `Failed: ${failedError}`
      : `Executed ${doneCount} step${doneCount === 1 ? '' : 's'} (${triggerType}).`;
    await run.save();
  }

  await Workflow.findByIdAndUpdate(workflow._id, {
    lastRunAt: new Date(),
    lastRunStatus: run.status,
    $inc: { runCount: existingRun ? 0 : 1 },
  });

  if (resolvedProject) {
    emitToProject(resolvedProject._id, 'project:workflow-run', {
      projectId: resolvedProject._id.toString(),
      workflowId: workflow._id.toString(),
      run,
    });
  }

  return run;
}

export async function dispatchWorkflowTrigger({ triggerType, project = null, ownerId = null, payload = {} }) {
  const effectiveOwner = ownerId || project?.owner?._id || project?.owner;
  if (!effectiveOwner) return [];

  const scopeFilter = project?._id
    ? { $or: [{ project: null }, { project: project._id }] }
    : {};

  const workflows = await Workflow.find({
    owner: effectiveOwner,
    enabled: true,
    'nodes.type': triggerType,
    ...scopeFilter,
  });

  const runs = [];
  for (const wf of workflows) {
    try {
      const run = await executeWorkflow({
        workflow: wf,
        triggerType,
        project,
        payload,
      });
      runs.push(run);
    } catch (err) {
      console.warn(`[workflow] Failed dispatching "${wf.name}" (${triggerType}):`, err.message);
    }
  }
  return runs;
}
