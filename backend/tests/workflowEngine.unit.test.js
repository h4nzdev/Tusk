import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCondition,
  interpolateTemplate,
  parseDelayMs,
} from '../src/services/workflowEngine.js';
import { parseScheduleExpression } from '../src/services/schedulerService.js';
import { serializeWorkflow } from '../src/controllers/workflowController.js';

test('evaluateCondition evaluates safe jexl expressions', async () => {
  assert.equal(await evaluateCondition('priority == "High"', { task: { priority: 'High' } }), true);
  assert.equal(await evaluateCondition('priority == "High"', { task: { priority: 'Low' } }), false);
  assert.equal(await evaluateCondition('urgency == "high" && branch == "main"', { ai: { urgency: 'high' }, branch: 'main' }), true);
  assert.equal(await evaluateCondition('', {}), true);
});

test('parseDelayMs parses human-readable durations', () => {
  assert.equal(parseDelayMs('15 minutes'), 15 * 60_000);
  assert.equal(parseDelayMs('30s'), 30_000);
  assert.equal(parseDelayMs('2 hours'), 2 * 3_600_000);
  assert.equal(parseDelayMs(''), 60_000);
});

test('interpolateTemplate replaces nested placeholders', () => {
  const out = interpolateTemplate('Shipped {{branch}} on {{project.name}}', {
    branch: 'main',
    project: { name: 'Tusk' },
  });
  assert.equal(out, 'Shipped main on Tusk');
});

test('parseScheduleExpression converts natural schedules and keeps cron', () => {
  assert.equal(parseScheduleExpression('Every Friday 17:00'), '0 17 * * 5');
  assert.equal(parseScheduleExpression('Daily 9:30 am'), '30 9 * * *');
  assert.equal(parseScheduleExpression('0 12 * * 1'), '0 12 * * 1');
});

test('serializeWorkflow strips encrypted API keys and sets hasApiKey', () => {
  const serialized = serializeWorkflow({
    _id: '507f1f77bcf86cd799439011',
    name: 'Test Flow',
    project: null,
    enabled: true,
    nodes: [
      {
        id: 'n1',
        type: 'ai_analyze',
        label: 'AI',
        apiMode: 'custom',
        apiKeyEncrypted: 'iv:tag:ciphertext',
      },
    ],
    edges: [],
  });
  assert.equal(serialized.projectId, 'all');
  assert.equal(serialized.nodes[0].apiKey, '');
  assert.equal(serialized.nodes[0].hasApiKey, true);
  assert.equal('apiKeyEncrypted' in serialized.nodes[0], false);
});
