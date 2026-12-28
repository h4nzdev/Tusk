import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  getToolCanvasByUser,
  isValidColor,
  saveToolCanvas,
  validateCanvasPayload,
} from '../src/controllers/toolController.js';
import { ToolCanvas } from '../src/models/ToolCanvas.js';

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('isValidColor accepts hex, rgb/rgba, transparent, and rejects invalid strings', () => {
  assert.equal(isValidColor('#1f4fd6'), true);
  assert.equal(isValidColor('#fff'), true);
  assert.equal(isValidColor('rgba(31, 79, 214, 0.5)'), true);
  assert.equal(isValidColor('transparent'), true);
  assert.equal(isValidColor('javascript:alert(1)'), false);
  assert.equal(isValidColor('#zzzzzz'), false);
});

test('validateCanvasPayload accepts valid rect, circle, and line shapes', () => {
  const result = validateCanvasPayload({
    name: '  Wireframe  ',
    data: JSON.stringify({
      shapes: [
        { id: 'r1', type: 'rect', x: 10, y: 20, width: 120, height: 80, fill: '#dbeafe', stroke: '#1f4fd6', strokeWidth: 2 },
        { id: 'c1', type: 'circle', x: 150, y: 40, width: 60, height: 60, fill: '#fef08a', stroke: '#ca8a04', strokeWidth: 3 },
        { id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 100, stroke: '#111827', strokeWidth: 2 },
      ],
    }),
  });

  assert.equal(result.name, 'Wireframe');
  assert.equal(result.data.version, 1);
  assert.equal(result.data.shapes.length, 3);
  assert.equal(result.data.shapes[2].fill, 'none');
});

test('validateCanvasPayload rejects empty canvas, invalid JSON, bad colors, and out-of-range strokeWidth', () => {
  assert.throws(() => validateCanvasPayload({ data: { shapes: [] } }), /at least one shape/i);
  assert.throws(() => validateCanvasPayload({ data: '{not-json' }), /valid JSON/i);
  assert.throws(
    () => validateCanvasPayload({
      data: { shapes: [{ type: 'rect', x: 0, y: 0, width: 50, height: 50, fill: 'not-a-color', stroke: '#000', strokeWidth: 2 }] },
    }),
    /invalid color/i,
  );
  assert.throws(
    () => validateCanvasPayload({
      data: { shapes: [{ type: 'rect', x: 0, y: 0, width: 50, height: 50, fill: '#fff', stroke: '#000', strokeWidth: 99 }] },
    }),
    /stroke width/i,
  );
});

test('saveToolCanvas persists validated canvas via ToolCanvas.findOneAndUpdate', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const original = ToolCanvas.findOneAndUpdate;
  let captured = null;

  ToolCanvas.findOneAndUpdate = async (filter, update) => {
    captured = { filter, update };
    return { _id: new mongoose.Types.ObjectId(), ...update };
  };
  t.after(() => { ToolCanvas.findOneAndUpdate = original; });

  const req = {
    user: { _id: userId, role: 'developer' },
    body: {
      name: 'Sprint Sketch',
      data: { shapes: [{ id: 'r1', type: 'rect', x: 10, y: 10, width: 90, height: 60, fill: '#dbeafe', stroke: '#1f4fd6', strokeWidth: 2 }] },
    },
  };
  const res = createMockRes();
  let err = null;

  await saveToolCanvas(req, res, (e) => { err = e; });

  assert.equal(err, null);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(String(captured.filter.userId), String(userId));
  assert.equal(captured.update.name, 'Sprint Sketch');
});

test('getToolCanvasByUser enforces ownership and returns saved canvas', async (t) => {
  const userId = new mongoose.Types.ObjectId();
  const otherId = new mongoose.Types.ObjectId();
  const original = ToolCanvas.findOne;

  ToolCanvas.findOne = () => ({
    sort: async () => ({ _id: 'c1', userId, name: 'Saved', data: { version: 1, shapes: [] } }),
  });
  t.after(() => { ToolCanvas.findOne = original; });

  const res = createMockRes();
  let err = null;
  await getToolCanvasByUser({ user: { _id: userId, role: 'developer' }, params: { userId: String(userId) } }, res, (e) => { err = e; });
  assert.equal(err, null);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.canvas.name, 'Saved');

  let forbiddenErr = null;
  await getToolCanvasByUser(
    { user: { _id: userId, role: 'developer' }, params: { userId: String(otherId) } },
    createMockRes(),
    (e) => { forbiddenErr = e; },
  );
  assert.equal(forbiddenErr?.statusCode, 403);
});

test('validateCanvasPayload validates diagram and docs tool kinds', () => {
  const diagram = validateCanvasPayload({
    kind: 'diagram',
    name: 'Core DB',
    data: {
      tables: [{ id: 't1', name: 'users', x: 50, y: 60, columns: [{ id: 'c1', name: 'id', type: 'uuid', pk: true }] }],
      relations: [{ id: 'r1', fromTable: 't1', toTable: 't2', label: '1:N' }],
    },
  });
  assert.equal(diagram.kind, 'diagram');
  assert.equal(diagram.data.tables.length, 1);

  const docs = validateCanvasPayload({
    kind: 'docs',
    data: {
      items: [{ id: 'p1', title: 'Feature Prompt', kind: 'prompt', content: 'Build {{feature}}' }],
    },
  });
  assert.equal(docs.kind, 'docs');
  assert.equal(docs.data.items.length, 1);

  assert.throws(() => validateCanvasPayload({ kind: 'diagram', data: { tables: [] } }), /at least one table/i);
  assert.throws(() => validateCanvasPayload({ kind: 'docs', data: { items: [] } }), /at least one doc/i);
});
