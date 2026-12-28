import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampStrokeWidth,
  createShapeFromDrag,
  deleteShape,
  deserializeCanvas,
  moveShape,
  resizeShape,
  serializeCanvas,
  updateShapeStyle,
} from '../../src/lib/toolCanvas.js';

test('shape workflow: draw rect, circle, and line, then move, resize, restyle, serialize, and delete', () => {
  const style = { fill: '#dbeafe', stroke: '#1f4fd6', strokeWidth: 2 };

  const rect = createShapeFromDrag('rect', { x: 20, y: 30 }, { x: 140, y: 110 }, style, 'r1');
  const circle = createShapeFromDrag('circle', { x: 200, y: 50 }, { x: 280, y: 130 }, style, 'c1');
  const line = createShapeFromDrag('line', { x: 10, y: 10 }, { x: 90, y: 90 }, style, 'l1');

  assert.equal(rect.width, 120);
  assert.equal(rect.height, 80);
  assert.equal(circle.type, 'circle');
  assert.equal(line.fill, 'none');

  // Tiny accidental clicks are ignored
  assert.equal(createShapeFromDrag('rect', { x: 10, y: 10 }, { x: 12, y: 12 }, style), null);

  // Move and resize
  const movedRect = moveShape(rect, 30, -10);
  assert.equal(movedRect.x, 50);
  assert.equal(movedRect.y, 20);

  const resizedRect = resizeShape(movedRect, 'se', { x: 210, y: 150 });
  assert.equal(resizedRect.width, 160);
  assert.equal(resizedRect.height, 130);

  const resizedLine = resizeShape(line, 'end', { x: 180, y: 120 });
  assert.equal(resizedLine.x2, 180);
  assert.equal(resizedLine.y2, 120);

  // Style update & validation
  let shapes = [resizedRect, circle, resizedLine];
  shapes = updateShapeStyle(shapes, 'r1', { fill: '#fde047', stroke: '#dc2626', strokeWidth: 5 });
  assert.equal(shapes[0].fill, '#fde047');
  assert.equal(shapes[0].stroke, '#dc2626');
  assert.equal(shapes[0].strokeWidth, 5);
  assert.equal(clampStrokeWidth(999), 24);
  assert.equal(clampStrokeWidth(-5), 0);

  // Serialize -> JSON -> Deserialize round-trip
  const json = JSON.stringify(serializeCanvas(shapes));
  const restored = deserializeCanvas(json);
  assert.equal(restored.length, 3);
  assert.equal(restored[0].id, 'r1');

  // Delete selected shape
  const remaining = deleteShape(restored, 'c1');
  assert.equal(remaining.length, 2);
  assert.equal(remaining.some((s) => s.id === 'c1'), false);
});
