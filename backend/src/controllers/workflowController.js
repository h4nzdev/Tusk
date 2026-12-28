import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { encryptSecret } from '../utils/secret.js';
import { Project } from '../models/Project.js';
import { Workflow, WORKFLOW_NODE_TYPES } from '../models/Workflow.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { executeWorkflow } from '../services/workflowEngine.js';
import { cancelWorkflowSchedule, syncWorkflowSchedule } from '../services/schedulerService.js';

const VALID_TYPES = new Set(WORKFLOW_NODE_TYPES);

export function serializeWorkflow(doc) {
  const obj = doc?.toObject ? doc.toObject() : { ...doc };
  return {
    id: (obj._id || obj.id || '').toString(),
    name: obj.name || 'Untitled workflow',
    description: obj.description || '',
    projectId: obj.project ? obj.project.toString() : 'all',
    enabled: Boolean(obj.enabled),
    nodes: (obj.nodes || []).map((n) => ({
      id: n.id,
      type: n.type,
      label: n.label || '',
      sub: n.sub || '',
      x: Number(n.x || 0),
      y: Number(n.y || 0),
      config: n.config || '',
      apiMode: n.apiMode === 'custom' ? 'custom' : 'system',
      apiProvider: n.apiProvider || '',
      apiModel: n.apiModel || '',
      apiEndpoint: n.apiEndpoint || '',
      apiKey: '',
      hasApiKey: Boolean(n.apiKeyEncrypted),
    })),
    edges: (obj.edges || []).map((e) => ({
      id: e.id,
      from: e.from,
      to: e.to,
    })),
    lastRunAt: obj.lastRunAt || null,
    lastRunStatus: obj.lastRunStatus || '',
    runCount: Number(obj.runCount || 0),
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

function sanitizeNodes(rawNodes = [], existingNodes = []) {
  const existingMap = new Map((existingNodes || []).map((n) => [n.id, n]));
  return (Array.isArray(rawNodes) ? rawNodes : [])
    .filter((n) => n && typeof n === 'object' && n.id && VALID_TYPES.has(n.type))
    .slice(0, 60)
    .map((n) => {
      const prev = existingMap.get(String(n.id));
      let apiKeyEncrypted = prev?.apiKeyEncrypted || '';
      if (n.clearApiKey) {
        apiKeyEncrypted = '';
      } else if (typeof n.apiKey === 'string' && n.apiKey.trim()) {
        apiKeyEncrypted = encryptSecret(n.apiKey.trim());
      }
      return {
        id: String(n.id).trim().slice(0, 64),
        type: n.type,
        label: String(n.label || '').trim().slice(0, 80),
        sub: String(n.sub || '').trim().slice(0, 120),
        x: Number.isFinite(Number(n.x)) ? Math.round(Number(n.x)) : 0,
        y: Number.isFinite(Number(n.y)) ? Math.round(Number(n.y)) : 0,
        config: String(n.config || '').trim().slice(0, 500),
        apiMode: n.apiMode === 'custom' ? 'custom' : 'system',
        apiProvider: String(n.apiProvider || '').trim().slice(0, 60),
        apiModel: String(n.apiModel || '').trim().slice(0, 100),
        apiEndpoint: String(n.apiEndpoint || '').trim().slice(0, 300),
        apiKeyEncrypted,
      };
    });
}

function sanitizeEdges(rawEdges = [], nodes = []) {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const seen = new Set();
  return (Array.isArray(rawEdges) ? rawEdges : [])
    .filter((e) => {
      if (!e || !e.from || !e.to || e.from === e.to) return false;
      if (!nodeIds.has(String(e.from)) || !nodeIds.has(String(e.to))) return false;
      const key = `${e.from}->${e.to}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 120)
    .map((e, idx) => ({
      id: String(e.id || `e-${idx + 1}`).trim().slice(0, 64),
      from: String(e.from).trim(),
      to: String(e.to).trim(),
    }));
}

async function resolveProjectScope(projectId, userId) {
  if (!projectId || projectId === 'all') return null;
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw new AppError('Invalid project ID.', 400);
  }
  const project = await Project.findOne({
    _id: projectId,
    $or: [{ owner: userId }, { collaborators: userId }],
  }).select('_id');
  if (!project) throw new AppError('Project not found.', 404);
  return project._id;
}

export const listWorkflows = asyncHandler(async (req, res) => {
  const workflows = await Workflow.find({ owner: req.user._id }).sort({ updatedAt: -1 });
  res.json({ workflows: workflows.map(serializeWorkflow) });
});

export const createWorkflow = asyncHandler(async (req, res) => {
  const name = String(req.body.name || 'New workflow').trim().slice(0, 120) || 'New workflow';
  const description = String(req.body.description || '').trim().slice(0, 500);
  const project = await resolveProjectScope(req.body.projectId, req.user._id);
  const nodes = sanitizeNodes(req.body.nodes);
  const edges = sanitizeEdges(req.body.edges, nodes);

  const workflow = await Workflow.create({
    owner: req.user._id,
    project,
    name,
    description,
    enabled: Boolean(req.body.enabled),
    nodes,
    edges,
  });

  await syncWorkflowSchedule(workflow).catch(() => {});
  res.status(201).json({ workflow: serializeWorkflow(workflow) });
});

export const updateWorkflow = asyncHandler(async (req, res) => {
  const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
  if (!workflow) throw new AppError('Workflow not found.', 404);

  if (req.body.name !== undefined) {
    workflow.name = String(req.body.name || '').trim().slice(0, 120) || 'Untitled workflow';
  }
  if (req.body.description !== undefined) {
    workflow.description = String(req.body.description || '').trim().slice(0, 500);
  }
  if (req.body.enabled !== undefined) {
    workflow.enabled = Boolean(req.body.enabled);
  }
  if (req.body.projectId !== undefined) {
    workflow.project = await resolveProjectScope(req.body.projectId, req.user._id);
  }
  if (req.body.nodes !== undefined) {
    workflow.nodes = sanitizeNodes(req.body.nodes, workflow.nodes);
  }
  if (req.body.edges !== undefined) {
    workflow.edges = sanitizeEdges(req.body.edges, workflow.nodes);
  }

  await workflow.save();
  await syncWorkflowSchedule(workflow).catch(() => {});
  res.json({ workflow: serializeWorkflow(workflow) });
});

export const deleteWorkflow = asyncHandler(async (req, res) => {
  const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
  if (!workflow) throw new AppError('Workflow not found.', 404);

  await cancelWorkflowSchedule(workflow._id.toString()).catch(() => {});
  await WorkflowRun.deleteMany({ workflow: workflow._id });
  await workflow.deleteOne();
  res.json({ ok: true });
});

export const runWorkflowNow = asyncHandler(async (req, res) => {
  const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id });
  if (!workflow) throw new AppError('Workflow not found.', 404);

  let project = null;
  const targetProjectId = req.body?.projectId && req.body.projectId !== 'all'
    ? req.body.projectId
    : workflow.project?.toString();
  if (targetProjectId && mongoose.Types.ObjectId.isValid(targetProjectId)) {
    project = await Project.findOne({
      _id: targetProjectId,
      $or: [{ owner: req.user._id }, { collaborators: req.user._id }],
    });
  } else {
    project = await Project.findOne({ owner: req.user._id }).sort({ updatedAt: -1 });
  }

  const run = await executeWorkflow({
    workflow,
    triggerType: 'manual',
    project,
    payload: req.body?.payload || { branch: 'main' },
    skipDelays: req.body?.skipDelays !== false,
  });

  const refreshed = await Workflow.findById(workflow._id);
  res.status(201).json({ run, workflow: serializeWorkflow(refreshed) });
});

export const listWorkflowRuns = asyncHandler(async (req, res) => {
  const workflow = await Workflow.findOne({ _id: req.params.id, owner: req.user._id }).select('_id');
  if (!workflow) throw new AppError('Workflow not found.', 404);
  const runs = await WorkflowRun.find({ workflow: workflow._id }).sort({ createdAt: -1 }).limit(20);
  res.json({ runs });
});
