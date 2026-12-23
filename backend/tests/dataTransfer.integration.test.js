import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import mongoose from 'mongoose';
import { createDataRouter } from '../src/routes/dataRoutes.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { AppError } from '../src/utils/AppError.js';
import { EXPORT_VERSION } from '../src/services/dataTransferService.js';

function cloneDoc(doc) {
  const copy = { ...doc };
  if (Array.isArray(doc.milestones)) copy.milestones = doc.milestones.map((m) => ({ ...m }));
  if (Array.isArray(doc.completed)) copy.completed = [...doc.completed];
  if (Array.isArray(doc.inProgress)) copy.inProgress = [...doc.inProgress];
  if (Array.isArray(doc.blockers)) copy.blockers = [...doc.blockers];
  return copy;
}

function createMemoryModel(initialDocs = []) {
  const docs = initialDocs.map(cloneDoc);

  function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, cond]) => {
      const val = String(doc[key] ?? '');
      if (cond && typeof cond === 'object' && Array.isArray(cond.$in)) {
        return cond.$in.map(String).includes(val);
      }
      return val === String(cond ?? '');
    });
  }

  return {
    docs,
    find(filter = {}) {
      const result = docs.filter((d) => matches(d, filter));
      const chain = {
        sort() {
          return chain;
        },
        select() {
          return chain;
        },
        async lean() {
          return result.map(cloneDoc);
        },
      };
      return chain;
    },
    async create(doc) {
      const saved = { _id: new mongoose.Types.ObjectId(), ...cloneDoc(doc) };
      docs.push(saved);
      return cloneDoc(saved);
    },
    async insertMany(items) {
      const saved = items.map((doc) => ({ _id: new mongoose.Types.ObjectId(), ...cloneDoc(doc) }));
      docs.push(...saved);
      return saved.map(cloneDoc);
    },
    async deleteMany(filter = {}) {
      let deletedCount = 0;
      for (let i = docs.length - 1; i >= 0; i -= 1) {
        if (matches(docs[i], filter)) {
          docs.splice(i, 1);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    },
  };
}

/**
 * Dispatches an HTTP request directly through the Express app in-process
 * (runs express.json, routing, headers, and errorHandler without binding a TCP port).
 */
function requestApp(app, { method = 'GET', url, headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const reqStream = new PassThrough();
    const req = new http.IncomingMessage(reqStream);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
    );

    const payloadBuf = body !== undefined ? Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8') : null;
    if (payloadBuf) {
      req.headers['content-length'] = String(payloadBuf.byteLength);
    }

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

describe('data export/import HTTP integration tests', () => {
  const userA = new mongoose.Types.ObjectId();
  const userB = new mongoose.Types.ObjectId();
  const projectAId = new mongoose.Types.ObjectId();
  const projectBId = new mongoose.Types.ObjectId();
  const milestoneAId = new mongoose.Types.ObjectId();

  let app;
  let models;
  let tmpDir;

  before(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tusk-data-test-'));

    models = {
      Project: createMemoryModel([
        {
          _id: projectAId,
          owner: userA,
          name: 'Alpha Portal',
          clientName: 'Alpha Co',
          clientEmail: 'alpha@co.test',
          description: 'Client workspace',
          status: 'In progress',
          repoUrl: 'https://github.com/alpha/portal',
          repoSummary: 'Vite + Express',
          milestones: [{ _id: milestoneAId, label: 'Launch', done: false }],
          shareEnabled: true,
          shareViewOnly: true,
          sharePasscode: 'SECRET-PIN',
        },
        {
          _id: projectBId,
          owner: userB,
          name: 'Other User Project',
          milestones: [],
        },
      ]),
      Task: createMemoryModel([
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectAId,
          owner: userA,
          milestoneId: milestoneAId,
          title: 'Build export route',
          description: 'Return JSON attachment',
          status: 'In progress',
          priority: 'High',
          dueDate: new Date('2026-12-31T00:00:00.000Z'),
        },
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectBId,
          owner: userB,
          title: 'Private task',
        },
      ]),
      Update: createMemoryModel([
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectAId,
          owner: userA,
          milestoneId: milestoneAId,
          title: 'Sprint 1',
          summary: 'Shipped core API',
          completed: ['Auth'],
          inProgress: ['Export'],
          blockers: [],
          status: 'Published',
        },
      ]),
      Message: createMemoryModel([
        {
          _id: new mongoose.Types.ObjectId(),
          project: projectAId,
          senderRole: 'developer',
          senderName: 'Dev A',
          text: 'Ready for review',
        },
      ]),
    };

    const testAuth = (req, _res, next) => {
      const header = req.headers.authorization || '';
      if (header === 'Bearer user-a') {
        req.user = { _id: userA };
        return next();
      }
      if (header === 'Bearer user-b') {
        req.user = { _id: userB };
        return next();
      }
      return next(new AppError('Please sign in first.', 401));
    };

    app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use('/api/data', createDataRouter({ authMiddleware: testAuth, models }));
    app.use(errorHandler);
  });

  after(async () => {
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects unauthenticated export and import requests with 401', async () => {
    const expRes = await requestApp(app, { method: 'GET', url: '/api/data/export' });
    assert.equal(expRes.status, 401);

    const impRes = await requestApp(app, {
      method: 'POST',
      url: '/api/data/import',
      headers: { 'Content-Type': 'application/json' },
      body: { version: EXPORT_VERSION, data: {} },
    });
    assert.equal(impRes.status, 401);
  });

  it('exports user data to a file and restores it accurately with remapped IDs', async () => {
    // 1. Export User A data and write to a file
    const exportRes = await requestApp(app, {
      method: 'GET',
      url: '/api/data/export',
      headers: { Authorization: 'Bearer user-a' },
    });
    assert.equal(exportRes.status, 200);
    assert.match(String(exportRes.headers['content-type'] || ''), /application\/json/);
    assert.match(
      String(exportRes.headers['content-disposition'] || ''),
      /^attachment; filename="tusk-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );

    const exportFilePath = path.join(tmpDir, 'backup.json');
    await fs.writeFile(exportFilePath, exportRes.text, 'utf8');

    const parsedExport = JSON.parse(exportRes.text);
    assert.equal(parsedExport.version, EXPORT_VERSION);
    assert.equal(parsedExport.data.projects.length, 1);
    assert.equal(parsedExport.data.projects[0].name, 'Alpha Portal');
    assert.equal(parsedExport.data.projects[0].sharePasscode, undefined);
    assert.equal(parsedExport.data.tasks.length, 1);
    assert.equal(parsedExport.data.updates.length, 1);
    assert.equal(parsedExport.data.messages.length, 1);

    // 2. Read the file back and import into User B with mode=replace
    const restoredRaw = await fs.readFile(exportFilePath, 'utf8');
    const importRes = await requestApp(app, {
      method: 'POST',
      url: '/api/data/import?mode=replace',
      headers: {
        Authorization: 'Bearer user-b',
        'Content-Type': 'application/json',
      },
      body: restoredRaw,
    });
    assert.equal(importRes.status, 201);
    assert.deepEqual(importRes.json(), {
      mode: 'replace',
      imported: { projects: 1, tasks: 1, updates: 1, messages: 1 },
    });

    // 3. Re-export User B and verify data & relationships were restored accurately
    const verifyRes = await requestApp(app, {
      method: 'GET',
      url: '/api/data/export',
      headers: { Authorization: 'Bearer user-b' },
    });
    assert.equal(verifyRes.status, 200);
    const verifyData = verifyRes.json();

    assert.equal(verifyData.data.projects.length, 1);
    const restoredProj = verifyData.data.projects[0];
    assert.equal(restoredProj.name, 'Alpha Portal');
    assert.notEqual(restoredProj.id, String(projectAId));
    assert.equal(restoredProj.milestones.length, 1);
    assert.equal(restoredProj.milestones[0].label, 'Launch');
    assert.notEqual(restoredProj.milestones[0].id, String(milestoneAId));

    const restoredTask = verifyData.data.tasks[0];
    assert.equal(restoredTask.title, 'Build export route');
    assert.equal(restoredTask.projectId, restoredProj.id);
    assert.equal(restoredTask.milestoneId, restoredProj.milestones[0].id);
    assert.equal(restoredTask.dueDate, '2026-12-31T00:00:00.000Z');

    const restoredUpdate = verifyData.data.updates[0];
    assert.equal(restoredUpdate.title, 'Sprint 1');
    assert.equal(restoredUpdate.projectId, restoredProj.id);
    assert.equal(restoredUpdate.milestoneId, restoredProj.milestones[0].id);

    const restoredMessage = verifyData.data.messages[0];
    assert.equal(restoredMessage.text, 'Ready for review');
    assert.equal(restoredMessage.projectId, restoredProj.id);

    // 4. Default mode=merge appends without deleting existing projects
    const mergeRes = await requestApp(app, {
      method: 'POST',
      url: '/api/data/import',
      headers: {
        Authorization: 'Bearer user-b',
        'Content-Type': 'application/json',
      },
      body: restoredRaw,
    });
    assert.equal(mergeRes.status, 201);
    const afterMerge = (
      await requestApp(app, {
        method: 'GET',
        url: '/api/data/export',
        headers: { Authorization: 'Bearer user-b' },
      })
    ).json();
    assert.equal(afterMerge.data.projects.length, 2);
    assert.equal(afterMerge.data.tasks.length, 2);
  });

  it('returns 400 on invalid import payload or mode', async () => {
    const badVersion = await requestApp(app, {
      method: 'POST',
      url: '/api/data/import',
      headers: {
        Authorization: 'Bearer user-a',
        'Content-Type': 'application/json',
      },
      body: { version: 2, data: {} },
    });
    assert.equal(badVersion.status, 400);

    const badMode = await requestApp(app, {
      method: 'POST',
      url: '/api/data/import?mode=wipe',
      headers: {
        Authorization: 'Bearer user-a',
        'Content-Type': 'application/json',
      },
      body: { version: EXPORT_VERSION, data: { projects: [] } },
    });
    assert.equal(badMode.status, 400);
  });
});
