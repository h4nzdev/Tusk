import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ToolCanvas } from '../models/ToolCanvas.js';

const ALLOWED_KINDS = new Set(['canvas', 'diagram', 'docs']);
const ALLOWED_TYPES = new Set(['rect', 'circle', 'line']);
const COLOR_RE = /^(transparent|none|#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/i;

export function isValidColor(value) {
  return typeof value === 'string' && COLOR_RE.test(value.trim());
}

function parseJsonData(raw) {
  let parsed = raw;
  if (typeof parsed === 'string') {
    if (!parsed.trim()) throw new AppError('Tool data cannot be empty.', 400);
    try {
      parsed = JSON.parse(parsed);
    } catch {
      throw new AppError('Tool data must be valid JSON.', 400);
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('Tool data must be a JSON object.', 400);
  }
  return parsed;
}

function validateCanvasShapes(parsed) {
  const shapes = parsed.shapes;
  if (!Array.isArray(shapes) || shapes.length === 0) {
    throw new AppError('Add at least one shape before saving the canvas.', 400);
  }

  const cleanShapes = shapes.map((shape, index) => {
    if (!shape || typeof shape !== 'object') {
      throw new AppError(`Shape #${index + 1} is invalid.`, 400);
    }
    if (!ALLOWED_TYPES.has(shape.type)) {
      throw new AppError(`Shape #${index + 1} has unsupported type "${shape.type}".`, 400);
    }

    const strokeWidth = Number(shape.strokeWidth ?? 2);
    if (!Number.isFinite(strokeWidth) || strokeWidth < 0 || strokeWidth > 40) {
      throw new AppError(`Shape #${index + 1} stroke width must be between 0 and 40.`, 400);
    }

    const fill = shape.type === 'line' ? 'none' : String(shape.fill ?? '#dbeafe').trim();
    const stroke = String(shape.stroke ?? '#1f4fd6').trim();
    if (!isValidColor(fill) || !isValidColor(stroke)) {
      throw new AppError(`Shape #${index + 1} has an invalid color value.`, 400);
    }

    const num = (val, label) => {
      const n = Number(val);
      if (!Number.isFinite(n)) throw new AppError(`Shape #${index + 1} has invalid ${label}.`, 400);
      return Math.round(n * 100) / 100;
    };

    const base = {
      id: String(shape.id || `shape-${index + 1}`).slice(0, 64),
      type: shape.type,
      fill,
      stroke,
      strokeWidth,
    };

    if (shape.type === 'line') {
      return {
        ...base,
        x1: num(shape.x1, 'x1'),
        y1: num(shape.y1, 'y1'),
        x2: num(shape.x2, 'x2'),
        y2: num(shape.y2, 'y2'),
      };
    }

    const width = num(shape.width, 'width');
    const height = num(shape.height, 'height');
    if (width < 2 || height < 2) {
      throw new AppError(`Shape #${index + 1} is too small.`, 400);
    }
    return {
      ...base,
      x: num(shape.x, 'x'),
      y: num(shape.y, 'y'),
      width,
      height,
    };
  });

  return { version: 1, shapes: cleanShapes };
}

function validateDiagramData(parsed) {
  if (!Array.isArray(parsed.tables) || parsed.tables.length === 0) {
    throw new AppError('Add at least one table before saving the database diagram.', 400);
  }
  const tables = parsed.tables.map((t, idx) => {
    if (!t || typeof t !== 'object') throw new AppError(`Table #${idx + 1} is invalid.`, 400);
    const cols = Array.isArray(t.columns) ? t.columns : [];
    return {
      id: String(t.id || `tbl-${idx + 1}`).slice(0, 64),
      name: String(t.name || `table_${idx + 1}`).trim().slice(0, 80),
      x: Number.isFinite(Number(t.x)) ? Math.round(Number(t.x)) : 80,
      y: Number.isFinite(Number(t.y)) ? Math.round(Number(t.y)) : 80,
      columns: cols.map((c, ci) => ({
        id: String(c?.id || `c-${ci + 1}`).slice(0, 64),
        name: String(c?.name || 'col').trim().slice(0, 80),
        type: String(c?.type || 'varchar').trim().slice(0, 32),
        pk: Boolean(c?.pk),
        fk: Boolean(c?.fk),
      })),
    };
  });
  const relations = Array.isArray(parsed.relations)
    ? parsed.relations
        .filter((r) => r && r.fromTable && r.toTable)
        .map((r, idx) => ({
          id: String(r.id || `rel-${idx + 1}`).slice(0, 64),
          fromTable: String(r.fromTable).slice(0, 64),
          toTable: String(r.toTable).slice(0, 64),
          label: String(r.label || '1:N').slice(0, 16),
        }))
    : [];
  return { version: 1, tables, relations };
}

function validateDocsData(parsed) {
  if (!Array.isArray(parsed.items) || parsed.items.length === 0) {
    throw new AppError('Add at least one doc or prompt template before saving.', 400);
  }
  const items = parsed.items.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new AppError(`Item #${idx + 1} is invalid.`, 400);
    return {
      id: String(item.id || `doc-${idx + 1}`).slice(0, 64),
      title: String(item.title || 'Untitled').trim().slice(0, 160),
      kind: item.kind === 'doc' ? 'doc' : 'prompt',
      tags: String(item.tags || '').slice(0, 200),
      content: String(item.content || '').slice(0, 50_000),
      updatedAt: String(item.updatedAt || new Date().toISOString()),
    };
  });
  return { version: 1, items };
}

export function validateCanvasPayload(body) {
  if (!body || typeof body !== 'object') {
    throw new AppError('Tool payload is required.', 400);
  }

  const kind = String(body.kind || 'canvas').trim().toLowerCase();
  if (!ALLOWED_KINDS.has(kind)) {
    throw new AppError(`Unsupported tool kind "${kind}".`, 400);
  }

  const parsed = parseJsonData(body.data);
  const data =
    kind === 'diagram'
      ? validateDiagramData(parsed)
      : kind === 'docs'
        ? validateDocsData(parsed)
        : validateCanvasShapes(parsed);

  const defaultName =
    kind === 'diagram' ? 'Database Schema' : kind === 'docs' ? 'Docs & Prompts' : 'Untitled Canvas';
  const name = String(body.name || defaultName).trim().slice(0, 120) || defaultName;

  return { kind, name, data };
}

export const saveToolCanvas = asyncHandler(async (req, res) => {
  const { kind, name, data } = validateCanvasPayload(req.body);
  const userId = req.user._id;

  const canvas = await ToolCanvas.findOneAndUpdate(
    { userId, kind },
    { userId, kind, name, data },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  res.status(200).json({ ok: true, canvas });
});

export const getToolCanvasByUser = asyncHandler(async (req, res) => {
  const rawParam = String(req.params.userId || '').trim();
  const targetUserId = rawParam === 'me' ? String(req.user._id) : rawParam;

  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Invalid user ID.', 400);
  }

  if (String(req.user._id) !== targetUserId && req.user.role !== 'admin') {
    throw new AppError('You do not have access to this tool data.', 403);
  }

  const kindParam = req.query?.kind ? String(req.query.kind).trim().toLowerCase() : '';
  if (kindParam && !ALLOWED_KINDS.has(kindParam)) {
    throw new AppError(`Unsupported tool kind "${kindParam}".`, 400);
  }

  const filter = kindParam
    ? kindParam === 'canvas'
      ? { userId: targetUserId, $or: [{ kind: 'canvas' }, { kind: { $exists: false } }] }
      : { userId: targetUserId, kind: kindParam }
    : { userId: targetUserId };

  const canvas = await ToolCanvas.findOne(filter).sort({ updatedAt: -1 });
  res.json({ ok: true, canvas: canvas || null });
});
