export const SHAPE_TYPES = ['rect', 'circle', 'line']
export const MIN_SIZE = 8
export const MAX_STROKE_WIDTH = 24

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

export function isValidHexColor(value) {
  return typeof value === 'string' && (value === 'transparent' || HEX_COLOR_RE.test(value.trim()))
}

export function clampStrokeWidth(value, fallback = 2) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.max(0, Math.min(MAX_STROKE_WIDTH, Math.round(num)))
}

export function createShapeFromDrag(type, start, end, style, id = `s-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`) {
  if (!SHAPE_TYPES.includes(type)) return null
  const strokeWidth = clampStrokeWidth(style?.strokeWidth, 2)
  const stroke = isValidHexColor(style?.stroke) ? style.stroke : '#1f4fd6'
  const fill = type === 'line' ? 'none' : isValidHexColor(style?.fill) ? style.fill : '#dbeafe'

  if (type === 'line') {
    const dx = end.x - start.x
    const dy = end.y - start.y
    if (Math.hypot(dx, dy) < MIN_SIZE) return null
    return {
      id,
      type: 'line',
      x1: Math.round(start.x),
      y1: Math.round(start.y),
      x2: Math.round(end.x),
      y2: Math.round(end.y),
      fill: 'none',
      stroke,
      strokeWidth: Math.max(1, strokeWidth),
    }
  }

  const x = Math.round(Math.min(start.x, end.x))
  const y = Math.round(Math.min(start.y, end.y))
  const width = Math.round(Math.abs(end.x - start.x))
  const height = Math.round(Math.abs(end.y - start.y))
  if (width < MIN_SIZE || height < MIN_SIZE) return null

  return { id, type, x, y, width, height, fill, stroke, strokeWidth }
}

export function moveShape(shape, dx, dy) {
  if (!shape) return shape
  if (shape.type === 'line') {
    return {
      ...shape,
      x1: Math.round(shape.x1 + dx),
      y1: Math.round(shape.y1 + dy),
      x2: Math.round(shape.x2 + dx),
      y2: Math.round(shape.y2 + dy),
    }
  }
  return {
    ...shape,
    x: Math.round(shape.x + dx),
    y: Math.round(shape.y + dy),
  }
}

export function resizeShape(shape, handle, point) {
  if (!shape) return shape
  if (shape.type === 'line') {
    if (handle === 'start') return { ...shape, x1: Math.round(point.x), y1: Math.round(point.y) }
    if (handle === 'end') return { ...shape, x2: Math.round(point.x), y2: Math.round(point.y) }
    return shape
  }

  let left = shape.x
  let top = shape.y
  let right = shape.x + shape.width
  let bottom = shape.y + shape.height

  if (handle.includes('w')) left = Math.min(point.x, right - MIN_SIZE)
  if (handle.includes('e')) right = Math.max(point.x, left + MIN_SIZE)
  if (handle.includes('n')) top = Math.min(point.y, bottom - MIN_SIZE)
  if (handle.includes('s')) bottom = Math.max(point.y, top + MIN_SIZE)

  return {
    ...shape,
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  }
}

export function updateShapeStyle(shapes, id, patch) {
  return shapes.map((shape) => {
    if (shape.id !== id) return shape
    const next = { ...shape }
    if (patch.fill !== undefined && shape.type !== 'line' && isValidHexColor(patch.fill)) {
      next.fill = patch.fill
    }
    if (patch.stroke !== undefined && isValidHexColor(patch.stroke)) {
      next.stroke = patch.stroke
    }
    if (patch.strokeWidth !== undefined) {
      next.strokeWidth = clampStrokeWidth(patch.strokeWidth, shape.strokeWidth)
    }
    return next
  })
}

export function deleteShape(shapes, id) {
  return shapes.filter((shape) => shape.id !== id)
}

export function serializeCanvas(shapes) {
  return {
    version: 1,
    shapes: Array.isArray(shapes) ? shapes : [],
  }
}

export function deserializeCanvas(raw) {
  let obj = raw
  if (typeof obj === 'string') {
    try {
      obj = JSON.parse(obj)
    } catch {
      return []
    }
  }
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.shapes)) return []
  return obj.shapes.filter((s) => s && SHAPE_TYPES.includes(s.type))
}
