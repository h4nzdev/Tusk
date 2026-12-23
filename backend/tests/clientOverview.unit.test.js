import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientOverview,
  normalizePriority,
} from '../src/services/clientOverviewService.js';

describe('clientOverviewService unit tests', () => {
  it('builds a client overview with task priorities, stats, and highlights', () => {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const overview = buildClientOverview({
      project: {
        name: 'Acme Portal',
        status: 'In progress',
        milestones: [
          { label: 'MVP', done: true },
          { label: 'Launch', done: false },
        ],
      },
      tasks: [
        { _id: 't1', title: 'Fix checkout', status: 'In progress', priority: 'High', dueDate: '2026-12-20T00:00:00.000Z' },
        { _id: 't2', title: 'Write docs', status: 'To do', priority: 'Low', dueDate: '2026-12-30T00:00:00.000Z' },
        { _id: 't3', title: 'Ship API', status: 'Completed', priority: 'Medium', dueDate: '2026-12-10T00:00:00.000Z' },
        { _id: 't4', title: 'Polish UI', status: 'In review', priority: 'High', dueDate: null },
      ],
      updates: [
        { title: 'Week 1', status: 'Published', publishedAt: new Date('2026-12-22T12:00:00.000Z') },
        { title: 'Draft', status: 'Draft', publishedAt: new Date('2026-12-23T12:00:00.000Z') },
      ],
      now,
    });

    assert.equal(overview.projectName, 'Acme Portal');
    assert.equal(overview.progress, 50);
    assert.equal(overview.stats.totalTasks, 4);
    assert.equal(overview.stats.completedTasks, 1);
    assert.equal(overview.stats.openTasks, 3);
    assert.equal(overview.stats.inProgress, 2);
    assert.equal(overview.stats.todo, 1);
    assert.equal(overview.stats.overdueCount, 1);
    assert.equal(overview.stats.openHighPriority, 2);
    assert.equal(overview.stats.publishedUpdates, 1);
    assert.deepEqual(overview.priorityBreakdown, { High: 2, Medium: 1, Low: 1 });
    assert.equal(overview.tasks[0].priority, 'High');
    assert.equal(overview.tasks[0].overdue, true);
    assert.equal(overview.tasks[3].overdue, false);
    assert.equal(overview.tasks[2].overdue, false, 'Completed tasks are never overdue');
    assert.ok(overview.highlights.some((h) => h.id === 'overdue'));
    assert.ok(overview.highlights.some((h) => h.id === 'high-priority'));
    assert.ok(overview.highlights.some((h) => h.id === 'latest-update'));
    assert.ok(overview.healthScore < 100);
  });

  it('handles empty projects and invalid values safely', () => {
    const overview = buildClientOverview({
      project: { name: 'Empty', status: 'Planning' },
      tasks: [
        { id: 'x1', title: 'Bad priority', status: 'To do', priority: 'Urgent', due: 'not-a-date' },
      ],
      updates: [],
      now: new Date('2026-12-23T12:00:00.000Z'),
    });

    assert.equal(overview.tasks[0].priority, 'Medium');
    assert.equal(overview.tasks[0].dueDate, null);
    assert.equal(overview.tasks[0].overdue, false);
    assert.equal(overview.stats.overdueCount, 0);
    assert.ok(overview.highlights.some((h) => h.id === 'no-updates'));

    const empty = buildClientOverview({ project: { name: 'Nothing', status: 'Done' } });
    assert.equal(empty.progress, 0);
    assert.equal(empty.stats.totalTasks, 0);
    assert.equal(empty.tasks.length, 0);
    assert.equal(empty.highlights[0].id, 'all-clear');
    assert.match(empty.summary, /No tasks have been added/);
  });

  it('normalizePriority maps known values and falls back to Medium', () => {
    assert.equal(normalizePriority('high'), 'High');
    assert.equal(normalizePriority(' LOW '), 'Low');
    assert.equal(normalizePriority('Medium'), 'Medium');
    assert.equal(normalizePriority('Urgent'), 'Medium');
    assert.equal(normalizePriority(null), 'Medium');
    assert.equal(normalizePriority(42), 'Medium');
  });

  it('supports client-local short date strings', () => {
    const overview = buildClientOverview({
      project: { name: 'Local', status: 'In progress' },
      tasks: [
        { id: 't1', title: 'Past due', status: 'To do', priority: 'High', due: '2026-12-01' },
        { id: 't2', title: 'Future', status: 'To do', priority: 'Low', due: '2026-12-31' },
      ],
      now: new Date('2026-12-23T12:00:00.000Z'),
    });
    assert.equal(overview.tasks[0].dueDate, '2026-12-01');
    assert.equal(overview.tasks[0].overdue, true);
    assert.equal(overview.tasks[1].overdue, false);
    assert.equal(overview.priorityBreakdown.High, 1);
  });
});
