import mongoose from 'mongoose';
import { Agenda } from 'agenda';
import { MongoBackend } from '@agendajs/mongo-backend';
import { Workflow } from '../models/Workflow.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { Project } from '../models/Project.js';
import { runAutopilotPollTick, runScheduledWatchdogTick } from './autopilotService.js';
import { executeWorkflow, registerWorkflowResumeScheduler } from './workflowEngine.js';

let agendaInstance = null;

const DAY_MAP = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

export function parseScheduleExpression(input) {
  const raw = String(input || '').trim();
  if (!raw) return '0 17 * * 5';

  // Already a 5-field cron expression
  if (/^[\d*/,-]+\s+[\d*/,-]+\s+[\d*/,-]+\s+[\d*/,-]+\s+[\d*/,-]+$/.test(raw)) {
    return raw;
  }

  const lower = raw.toLowerCase();
  const timeMatch = lower.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  let hour = 17;
  let minute = 0;
  if (timeMatch) {
    hour = Number(timeMatch[1]);
    minute = Number(timeMatch[2] || 0);
    if (timeMatch[3] === 'pm' && hour < 12) hour += 12;
    if (timeMatch[3] === 'am' && hour === 12) hour = 0;
    hour = Math.min(23, Math.max(0, hour));
    minute = Math.min(59, Math.max(0, minute));
  }

  for (const [name, dayNum] of Object.entries(DAY_MAP)) {
    if (new RegExp(`\\b${name}\\b`).test(lower)) {
      return `${minute} ${hour} * * ${dayNum}`;
    }
  }

  if (/\bdaily\b|\bevery day\b/.test(lower)) {
    return `${minute} ${hour} * * *`;
  }
  if (/\bhourly\b|\bevery hour\b/.test(lower)) {
    return '0 * * * *';
  }
  if (/^\d+\s+(second|minute|hour|day)s?$/.test(lower)) {
    return lower;
  }

  return '0 17 * * 5';
}

export async function syncWorkflowSchedule(workflow) {
  if (!agendaInstance || !workflow?._id) return;
  const workflowId = workflow._id.toString();
  await cancelWorkflowSchedule(workflowId);

  if (!workflow.enabled) return;
  const scheduleNode = (workflow.nodes || []).find((n) => n.type === 'schedule');
  if (!scheduleNode) return;

  const interval = parseScheduleExpression(scheduleNode.config);
  const job = agendaInstance.create('workflow:scheduled', { workflowId });
  job.repeatEvery(interval, { skipImmediate: true });
  job.unique({ name: 'workflow:scheduled', 'data.workflowId': workflowId });
  await job.save();
}

export async function cancelWorkflowSchedule(workflowId) {
  if (!agendaInstance || !workflowId) return;
  await agendaInstance.cancel({ name: 'workflow:scheduled', 'data.workflowId': String(workflowId) });
}

export async function startScheduler() {
  if (agendaInstance) return agendaInstance;

  const db = mongoose.connection?.db;
  if (!db) {
    throw new Error('MongoDB must be connected before starting Agenda scheduler.');
  }

  const agenda = new Agenda({
    backend: new MongoBackend({
      mongo: db,
      collection: 'tusk_jobs',
    }),
    processEvery: '30 seconds',
    defaultConcurrency: 5,
    maxConcurrency: 20,
  });

  agenda.define('autopilot:poll', async () => {
    await runAutopilotPollTick();
  });

  agenda.define('autopilot:watchdogs', async () => {
    await runScheduledWatchdogTick();
  });

  agenda.define('workflow:resume', async (job) => {
    const { runId, workflowId, nextNodeIds } = job.attrs.data || {};
    if (!runId || !workflowId || !Array.isArray(nextNodeIds) || !nextNodeIds.length) return;
    const [workflow, run] = await Promise.all([
      Workflow.findById(workflowId),
      WorkflowRun.findById(runId),
    ]);
    if (!workflow || !run) return;
    const project = run.project ? await Project.findById(run.project) : null;
    await executeWorkflow({
      workflow,
      triggerType: run.triggerType || 'manual',
      project,
      existingRun: run,
      startNodeIds: nextNodeIds,
    });
  });

  agenda.define('workflow:scheduled', async (job) => {
    const { workflowId } = job.attrs.data || {};
    if (!workflowId) return;
    const workflow = await Workflow.findById(workflowId);
    if (!workflow || !workflow.enabled) {
      await cancelWorkflowSchedule(workflowId);
      return;
    }
    const project = workflow.project
      ? await Project.findById(workflow.project)
      : await Project.findOne({ owner: workflow.owner }).sort({ updatedAt: -1 });
    await executeWorkflow({
      workflow,
      triggerType: 'schedule',
      project,
      payload: { scheduledAt: new Date().toISOString() },
    });
  });

  registerWorkflowResumeScheduler(async ({ runId, workflowId, nextNodeIds, delayMs }) => {
    const when = new Date(Date.now() + Math.max(1000, Number(delayMs || 1000)));
    await agenda.schedule(when, 'workflow:resume', { runId, workflowId, nextNodeIds });
  });

  await agenda.start();
  await agenda.every('1 minute', 'autopilot:poll');
  await agenda.every('15 minutes', 'autopilot:watchdogs');

  agendaInstance = agenda;

  const scheduledWorkflows = await Workflow.find({ enabled: true, 'nodes.type': 'schedule' });
  for (const wf of scheduledWorkflows) {
    await syncWorkflowSchedule(wf).catch(() => {});
  }

  console.log('Agenda scheduler started (MongoDB-backed)');
  return agenda;
}

export async function stopScheduler() {
  if (!agendaInstance) return;
  const current = agendaInstance;
  agendaInstance = null;
  await current.stop();
}
