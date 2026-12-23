import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPORT_VERSION,
  buildExportPayload,
  validateImportPayload,
} from '../src/services/dataTransferService.js';

describe('dataTransferService unit tests', () => {
  it('buildExportPayload formats workspace data and strips secrets', () => {
    const payload = buildExportPayload({
      exportedAt: new Date('2026-12-23T06:00:00.000Z'),
      projects: [
        {
          _id: 'proj-1',
          owner: 'user-secret-id',
          collaborators: ['user-2'],
          name: 'Tusk App',
          clientName: 'Acme Corp',
          clientEmail: 'client@acme.com',
          description: 'Portal build',
          status: 'In progress',
          repoUrl: 'https://github.com/acme/tusk',
          repoSummary: 'React + Express',
          milestones: [{ _id: 'ms-1', label: 'MVP', done: true }],
          shareEnabled: true,
          shareViewOnly: false,
          sharePasscode: 'encrypted-secret-pin',
          autopilot: { webhookSecret: 'whsec_12345' },
        },
      ],
      tasks: [
        {
          _id: 'task-1',
          project: 'proj-1',
          milestoneId: 'ms-1',
          title: 'Ship export',
          description: 'JSON export',
          status: 'Completed',
          priority: 'High',
          dueDate: new Date('2026-12-30T00:00:00.000Z'),
        },
      ],
      updates: [
        {
          _id: 'upd-1',
          project: 'proj-1',
          milestoneId: 'ms-1',
          title: 'Week 1',
          summary: 'On track',
          completed: ['Export API'],
          inProgress: ['Docs'],
          blockers: [],
          status: 'Published',
        },
      ],
      messages: [
        {
          _id: 'msg-1',
          project: 'proj-1',
          senderRole: 'client',
          senderName: 'Jane',
          text: 'Looks great!',
        },
      ],
    });

    assert.equal(payload.version, EXPORT_VERSION);
    assert.equal(payload.exportedAt, '2026-12-23T06:00:00.000Z');
    assert.equal(payload.data.projects.length, 1);
    assert.equal(payload.data.projects[0].sharePasscode, undefined);
    assert.equal(payload.data.projects[0].autopilot, undefined);
    assert.equal(payload.data.projects[0].owner, undefined);
    assert.deepEqual(payload.data.projects[0].milestones, [{ id: 'ms-1', label: 'MVP', done: true }]);
    assert.equal(payload.data.tasks[0].dueDate, '2026-12-30T00:00:00.000Z');
    assert.equal(payload.data.updates[0].status, 'Published');
    assert.equal(payload.data.messages[0].senderRole, 'client');
  });

  it('validateImportPayload accepts a valid payload and normalizes fields', () => {
    const normalized = validateImportPayload({
      version: EXPORT_VERSION,
      data: {
        projects: [
          {
            id: 'p1',
            name: '  Demo  ',
            clientEmail: 'Client@Example.COM',
            status: 'UnknownStatus',
            milestones: [{ id: 'm1', label: '  Phase 1 ', done: 1 }],
          },
        ],
        tasks: [
          {
            projectId: 'p1',
            milestoneId: 'm1',
            title: '  Task A ',
            status: 'BadStatus',
            priority: 'BadPrio',
            dueDate: '2026-12-31T00:00:00.000Z',
          },
        ],
        updates: [{ projectId: 'p1', title: 'Update 1', completed: ['  Done item  ', ''] }],
        messages: [{ projectId: 'p1', senderRole: 'invalid', text: '  Hello  ' }],
      },
    });

    assert.equal(normalized.data.projects[0].name, 'Demo');
    assert.equal(normalized.data.projects[0].clientEmail, 'client@example.com');
    assert.equal(normalized.data.projects[0].status, 'Planning');
    assert.deepEqual(normalized.data.projects[0].milestones, [{ id: 'm1', label: 'Phase 1', done: true }]);
    assert.equal(normalized.data.tasks[0].status, 'To do');
    assert.equal(normalized.data.tasks[0].priority, 'Medium');
    assert.ok(normalized.data.tasks[0].dueDate instanceof Date);
    assert.deepEqual(normalized.data.updates[0].completed, ['Done item']);
    assert.equal(normalized.data.messages[0].senderRole, 'developer');
    assert.equal(normalized.data.messages[0].text, 'Hello');
  });

  it('validateImportPayload rejects invalid payloads with 400 AppError', () => {
    const cases = [
      null,
      [],
      { version: 99, data: {} },
      { version: EXPORT_VERSION },
      { version: EXPORT_VERSION, data: { projects: 'not-an-array' } },
      { version: EXPORT_VERSION, data: { projects: [{ name: '   ' }] } },
      { version: EXPORT_VERSION, data: { projects: [], tasks: [{ projectId: 'p1', title: '' }] } },
      { version: EXPORT_VERSION, data: { projects: [], tasks: [{ title: 'No proj' }] } },
      {
        version: EXPORT_VERSION,
        data: { projects: [], tasks: [{ projectId: 'p1', title: 'Bad date', dueDate: 'not-a-date' }] },
      },
      { version: EXPORT_VERSION, data: { projects: [], updates: [{ projectId: 'p1', title: '' }] } },
      { version: EXPORT_VERSION, data: { projects: [], messages: [{ projectId: 'p1', text: '' }] } },
    ];

    for (const bad of cases) {
      assert.throws(
        () => validateImportPayload(bad),
        (err) => err.statusCode === 400,
      );
    }
  });
});
