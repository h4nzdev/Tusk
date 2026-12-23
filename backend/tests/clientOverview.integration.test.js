import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import express from 'express';
import mongoose from 'mongoose';
import clientRoutes from '../src/routes/clientRoutes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { Project } from '../src/models/Project.js';
import { Task } from '../src/models/Task.js';
import { Update } from '../src/models/Update.js';
import { encryptSecret } from '../src/utils/secret.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-client-overview';

function requestApp(app, { method = 'GET', url, headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const reqStream = new PassThrough();
    const req = new http.IncomingMessage(reqStream);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
    );

    const payloadBuf = body !== undefined ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    if (payloadBuf) req.headers['content-length'] = String(payloadBuf.byteLength);

    const res = new http.ServerResponse(req);
    const chunks = [];
    const resSocket = new PassThrough();
    resSocket.on('data', (chunk) => chunks.push(chunk));
    res.assignSocket(resSocket);

    res.on('finish', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const sepIdx = raw.indexOf('\r\n\r\n');
      const text = sepIdx >= 0 ? raw.slice(sepIdx + 4) : raw;
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        text,
        json: () => JSON.parse(text),
      });
    });
    res.on('error', reject);

    app(req, res);
    if (payloadBuf) req.push(payloadBuf);
    req.push(null);
  });
}

describe('client developer overview HTTP integration tests', () => {
  const projectId = new mongoose.Types.ObjectId();
  const sharedProject = {
    _id: projectId,
    name: 'Acme Portal',
    clientName: 'Acme',
    status: 'In progress',
    shareToken: 'share-ok',
    shareEnabled: true,
    sharePasscodeEnabled: true,
    sharePasscode: 'encrypted-pin',
    milestones: [{ label: 'Launch', done: false }],
    toObject() {
      return { ...this, toObject: undefined };
    },
  };
  const tasks = [
    { _id: new mongoose.Types.ObjectId(), project: projectId, title: 'Build API', status: 'In progress', priority: 'High', dueDate: null },
    { _id: new mongoose.Types.ObjectId(), project: projectId, title: 'Write docs', status: 'To do', priority: 'Low', dueDate: null },
  ];
  const updates = [
    { _id: new mongoose.Types.ObjectId(), project: projectId, title: 'Week 1', status: 'Published', createdAt: new Date('2026-12-20T00:00:00Z') },
  ];

  let app;
  let originals;

  before(() => {
    sharedProject.sharePasscode = encryptSecret('PIN-1234');
    originals = {
      projectFindOne: Project.findOne,
      taskFind: Task.find,
      updateFind: Update.find,
    };

    Project.findOne = (filter) => ({
      select: async () => {
        if (filter.shareToken === 'share-ok' && filter.shareEnabled === true) return sharedProject;
        return null;
      },
    });
    Task.find = () => ({
      sort: async () => tasks,
    });
    Update.find = () => ({
      sort: async () => updates,
    });

    app = express();
    app.use(express.json());
    app.use('/api/client', clientRoutes);
    app.use(errorHandler);
  });

  after(() => {
    Project.findOne = originals.projectFindOne;
    Task.find = originals.taskFind;
    Update.find = originals.updateFind;
  });

  it('returns 404 for an unknown or disabled share token', async () => {
    const res = await requestApp(app, { url: '/api/client/missing/overview' });
    assert.equal(res.status, 404);
    assert.match(res.json().message, /Shared project not found/);
  });

  it('enforces passcode protection and reports invalid passcode', async () => {
    const locked = await requestApp(app, { url: '/api/client/share-ok/overview' });
    assert.equal(locked.status, 200);
    assert.equal(locked.json().requiresPasscode, true);
    assert.equal(locked.json().invalidPasscode, false);

    const wrong = await requestApp(app, {
      url: '/api/client/share-ok/overview',
      headers: { 'X-Share-Passcode': 'WRONG' },
    });
    assert.equal(wrong.status, 200);
    const body = wrong.json();
    assert.equal(body.requiresPasscode, true);
    assert.equal(body.invalidPasscode, true);
    assert.equal(body.overview, undefined);
  });

  it('returns developer overview with task priorities for shared clients', async () => {
    const res = await requestApp(app, {
      url: '/api/client/share-ok/overview',
      headers: { 'X-Share-Passcode': 'pin-1234' },
    });
    assert.equal(res.status, 200);
    const body = res.json();
    assert.equal(body.overview.projectName, 'Acme Portal');
    assert.equal(body.overview.stats.totalTasks, 2);
    assert.equal(body.overview.stats.openHighPriority, 1);
    assert.deepEqual(body.overview.priorityBreakdown, { High: 1, Medium: 0, Low: 1 });
    assert.equal(body.overview.tasks[0].priority, 'High');
    assert.equal(body.overview.tasks[1].priority, 'Low');
    assert.equal(body.overview.sharePasscode, undefined);
    assert.ok(Array.isArray(body.overview.highlights));
  });
});
