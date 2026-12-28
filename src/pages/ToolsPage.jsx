import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookText, Circle, Database, Eraser, Minus, MousePointer2, Save, Shapes, Square, Trash2 } from 'lucide-react'
import { useApp } from '../state/store'
import { getAuthToken, toolService } from '../services'
import { Button } from '../components/ui'
import { DatabaseDiagramTool } from '../components/DatabaseDiagramTool'
import { PromptDocsTool } from '../components/PromptDocsTool'
import {
  clampStrokeWidth,
  createShapeFromDrag,
  deleteShape,
  deserializeCanvas,
  isValidHexColor,
  moveShape,
  resizeShape,
  serializeCanvas,
  updateShapeStyle,
} from '../lib/toolCanvas'

const CANVAS_W = 960
const CANVAS_H = 540
const LOCAL_STORAGE_KEY = 'tusk-tools-canvas-v1'

const TOOL_APPS = [
  {
    id: 'canvas',
    name: 'Canvas',
    desc: 'Full-screen shape canvas to draw rectangles, circles, and lines with custom styling.',
    icon: Shapes,
  },
  {
    id: 'diagram',
    name: 'Database Diagram',
    desc: 'Design database tables, columns, primary/foreign keys, and relationships with SQL export.',
    icon: Database,
  },
  {
    id: 'docs',
    name: 'Docs & Prompts',
    desc: 'Write workspace docs and reusable {{variable}} prompt templates with one-click copy.',
    icon: BookText,
  },
]

const TOOLS = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'line', label: 'Line', icon: Minus },
]

function getSvgPoint(svg, clientX, clientY) {
  const rect = svg.getBoundingClientRect()
  const scaleX = CANVAS_W / Math.max(rect.width, 1)
  const scaleY = CANVAS_H / Math.max(rect.height, 1)
  return {
    x: Math.max(0, Math.min(CANVAS_W, (clientX - rect.left) * scaleX)),
    y: Math.max(0, Math.min(CANVAS_H, (clientY - rect.top) * scaleY)),
  }
}

export function ToolsPage() {
  const { session, toast } = useApp()
  const svgRef = useRef(null)
  const [activeTool, setActiveTool] = useState(null)
  const [canvasName, setCanvasName] = useState('Untitled Canvas')
  const [tool, setTool] = useState('rect')
  const [shapes, setShapes] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [style, setStyle] = useState({ fill: '#dbeafe', stroke: '#1f4fd6', strokeWidth: 2 })
  const [draft, setDraft] = useState(null)
  const [dragState, setDragState] = useState(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [dbSynced, setDbSynced] = useState(false)
  const [statusError, setStatusError] = useState('')
  const hydratedRef = useRef(false)

  const selectedShape = shapes.find((s) => s.id === selectedId) ?? null
  const activeFill = selectedShape && selectedShape.type !== 'line' ? selectedShape.fill : style.fill
  const activeStroke = selectedShape ? selectedShape.stroke : style.stroke
  const activeStrokeWidth = selectedShape ? selectedShape.strokeWidth : style.strokeWidth

  useEffect(() => {
    let alive = true
    const loadCanvas = async () => {
      setLoading(true)
      setStatusError('')
      let hasLocal = false
      try {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (parsed?.name) setCanvasName(parsed.name)
          const localShapes = deserializeCanvas(parsed?.data)
          if (localShapes.length > 0 || parsed?.name) {
            setShapes(localShapes)
            setDbSynced(Boolean(parsed?.dbSynced))
            hasLocal = true
          }
        }
      } catch { /* ignore */ }

      try {
        if (!hasLocal && getAuthToken() && session?.id) {
          const res = await toolService.getByUser(session.id, 'canvas')
          if (!alive) return
          if (res?.canvas) {
            const dbName = res.canvas.name || 'Untitled Canvas'
            const dbShapes = deserializeCanvas(res.canvas.data)
            setCanvasName(dbName)
            setShapes(dbShapes)
            setDbSynced(true)
            try {
              localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ name: dbName, data: serializeCanvas(dbShapes), dbSynced: true }))
            } catch { /* ignore */ }
          }
        }
      } catch (err) {
        if (alive) setStatusError(err.message || 'Could not load saved canvas.')
      } finally {
        if (alive) {
          hydratedRef.current = true
          setLoading(false)
        }
      }
    }
    void loadCanvas()
    return () => { alive = false }
  }, [session?.id])

  useEffect(() => {
    if (!hydratedRef.current) return
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({ name: canvasName, data: serializeCanvas(shapes), dbSynced }),
      )
    } catch { /* ignore */ }
  }, [canvasName, shapes, dbSynced])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (!selectedId) return
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault()
        setShapes((cur) => deleteShape(cur, selectedId))
        setSelectedId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedId])

  const applyStyle = (patch) => {
    setStyle((cur) => ({ ...cur, ...patch }))
    if (selectedId) {
      setShapes((cur) => updateShapeStyle(cur, selectedId, patch))
      setDbSynced(false)
    }
  }

  const handleCanvasPointerDown = (event) => {
    if (!svgRef.current) return
    const pt = getSvgPoint(svgRef.current, event.clientX, event.clientY)

    if (tool === 'select') {
      if (event.target === svgRef.current) setSelectedId(null)
      return
    }

    event.currentTarget.setPointerCapture?.(event.pointerId)
    setSelectedId(null)
    setDraft({ type: tool, start: pt, end: pt })
  }

  const handleShapePointerDown = (event, shape) => {
    if (tool !== 'select' || !svgRef.current) return
    event.stopPropagation()
    const pt = getSvgPoint(svgRef.current, event.clientX, event.clientY)
    setSelectedId(shape.id)
    setDragState({ mode: 'move', id: shape.id, origin: pt, snapshot: shape })
  }

  const handleResizePointerDown = (event, shape, handle) => {
    if (!svgRef.current) return
    event.stopPropagation()
    setDragState({ mode: 'resize', id: shape.id, handle, snapshot: shape })
  }

  const handleCanvasPointerMove = (event) => {
    if (!svgRef.current) return
    const pt = getSvgPoint(svgRef.current, event.clientX, event.clientY)

    if (draft) {
      setDraft((cur) => (cur ? { ...cur, end: pt } : null))
      return
    }

    if (dragState?.mode === 'move') {
      const dx = pt.x - dragState.origin.x
      const dy = pt.y - dragState.origin.y
      setShapes((cur) => cur.map((s) => (s.id === dragState.id ? moveShape(dragState.snapshot, dx, dy) : s)))
      return
    }

    if (dragState?.mode === 'resize') {
      setShapes((cur) => cur.map((s) => (s.id === dragState.id ? resizeShape(dragState.snapshot, dragState.handle, pt) : s)))
    }
  }

  const handleCanvasPointerUp = () => {
    if (draft) {
      const created = createShapeFromDrag(draft.type, draft.start, draft.end, style)
      if (created) {
        setShapes((cur) => [...cur, created])
        setSelectedId(created.id)
        setDbSynced(false)
      }
      setDraft(null)
    }
    if (dragState) {
      setDbSynced(false)
      setDragState(null)
    }
  }

  const removeSelected = () => {
    if (!selectedId) return
    setShapes((cur) => deleteShape(cur, selectedId))
    setSelectedId(null)
    setDbSynced(false)
  }

  const clearCanvas = () => {
    setShapes([])
    setSelectedId(null)
    setDbSynced(false)
  }

  const handleSave = async () => {
    setStatusError('')
    const payload = {
      kind: 'canvas',
      name: canvasName.trim() || 'Untitled Canvas',
      data: serializeCanvas(shapes),
    }
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ ...payload, dbSynced: false }))
    } catch { /* ignore */ }

    if (shapes.length === 0) {
      setStatusError('Add at least one shape before saving to the database.')
      toast('Canvas is empty', 'error', 'Draw a rectangle, circle, or line first.')
      return
    }

    if (!getAuthToken()) {
      toast('Saved locally', 'neutral', 'Sign in to sync your canvas to the database.')
      return
    }

    setSaving(true)
    try {
      await toolService.save(payload)
      setDbSynced(true)
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ ...payload, dbSynced: true }))
      } catch { /* ignore */ }
      toast('Saved to database', 'success', `${shapes.length} shape${shapes.length === 1 ? '' : 's'} synced to your workspace.`)
    } catch (err) {
      setStatusError(err.message || 'Could not save canvas to database.')
      toast('Database save failed', 'error', 'Your draft is still safe in local storage.')
    } finally {
      setSaving(false)
    }
  }

  const previewShape = draft ? createShapeFromDrag(draft.type, draft.start, draft.end, style, 'preview') : null

  const renderShape = (shape, isPreview = false) => {
    const isSelected = !isPreview && shape.id === selectedId
    const common = {
      stroke: shape.stroke,
      strokeWidth: shape.strokeWidth,
      className: `tools-shape ${isSelected ? 'is-selected' : ''} ${tool === 'select' ? 'is-movable' : ''}`,
      onPointerDown: isPreview ? undefined : (e) => handleShapePointerDown(e, shape),
    }

    if (shape.type === 'rect') {
      return <rect key={shape.id} x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx={4} fill={shape.fill} {...common} />
    }
    if (shape.type === 'circle') {
      return (
        <ellipse
          key={shape.id}
          cx={shape.x + shape.width / 2}
          cy={shape.y + shape.height / 2}
          rx={shape.width / 2}
          ry={shape.height / 2}
          fill={shape.fill}
          {...common}
        />
      )
    }
    return <line key={shape.id} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} strokeLinecap="round" {...common} />
  }

  const renderSelectionHandles = () => {
    if (!selectedShape) return null
    if (selectedShape.type === 'line') {
      return (
        <g className="tools-handles">
          <circle
            cx={selectedShape.x1}
            cy={selectedShape.y1}
            r={6}
            className="tools-handle"
            onPointerDown={(e) => handleResizePointerDown(e, selectedShape, 'start')}
          />
          <circle
            cx={selectedShape.x2}
            cy={selectedShape.y2}
            r={6}
            className="tools-handle"
            onPointerDown={(e) => handleResizePointerDown(e, selectedShape, 'end')}
          />
        </g>
      )
    }

    const { x, y, width, height } = selectedShape
    const handles = [
      { key: 'nw', cx: x, cy: y },
      { key: 'ne', cx: x + width, cy: y },
      { key: 'sw', cx: x, cy: y + height },
      { key: 'se', cx: x + width, cy: y + height },
    ]
    return (
      <g className="tools-handles">
        <rect x={x} y={y} width={width} height={height} className="tools-selection-box" pointerEvents="none" />
        {handles.map((h) => (
          <rect
            key={h.key}
            x={h.cx - 5}
            y={h.cy - 5}
            width={10}
            height={10}
            rx={2}
            className={`tools-handle tools-handle--${h.key}`}
            onPointerDown={(e) => handleResizePointerDown(e, selectedShape, h.key)}
          />
        ))}
      </g>
    )
  }

  if (!activeTool) {
    return (
      <div className="page page--tools">
        <header className="page-head">
          <div className="page-head__text">
            <p className="eyebrow">Workspace</p>
            <h1 className="page-title">Tools</h1>
            <p className="page-head__desc">Pick a tool below to open it.</p>
          </div>
        </header>

        <section className="tools-hub" aria-label="Available tools">
          {TOOL_APPS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tools-app-card"
              onClick={() => setActiveTool(item.id)}
            >
              <span className="tools-app-card__icon" aria-hidden="true">
                <item.icon size={26} strokeWidth={1.9} />
              </span>
              <span className="tools-app-card__body">
                <span className="tools-app-card__name">{item.name}</span>
                <span className="tools-app-card__desc">{item.desc}</span>
              </span>
              <span className="tools-app-card__go" aria-hidden="true">
                <ArrowRight size={16} />
              </span>
            </button>
          ))}
        </section>
      </div>
    )
  }

  if (activeTool === 'diagram') {
    return <DatabaseDiagramTool onBack={() => setActiveTool(null)} />
  }

  if (activeTool === 'docs') {
    return <PromptDocsTool onBack={() => setActiveTool(null)} />
  }

  return (
    <div className="tools-fullscreen">
      <header className="tools-fs-head">
        <div className="tools-fs-head__left">
          <button type="button" className="tools-back" onClick={() => setActiveTool(null)}>
            <ArrowLeft size={14} aria-hidden="true" />
            All tools
          </button>
          <span className="tools-fs-badge">
            <Shapes size={13} aria-hidden="true" />
            Canvas
          </span>
          <input
            type="text"
            className="input tools-name-input"
            aria-label="Canvas name"
            value={canvasName}
            onChange={(e) => {
              setCanvasName(e.target.value)
              setDbSynced(false)
            }}
            maxLength={120}
            placeholder="Canvas name"
          />
        </div>
        <div className="tools-fs-head__right">
          <span className={`tools-sync-pill ${dbSynced ? 'is-synced' : ''}`}>
            {dbSynced ? 'Synced to DB' : 'Saved locally'}
          </span>
          <Button variant="primary" size="sm" icon={Save} disabled={saving || loading} onClick={handleSave}>
            {saving ? 'Saving…' : 'Save to DB'}
          </Button>
        </div>
      </header>

      <section className="tools-fs-body">
        <div className="tools-bar" role="toolbar" aria-label="Drawing toolbar">
          <div className="tools-bar__group" role="group" aria-label="Shape tools">
            {TOOLS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`tools-btn ${tool === item.id ? 'is-active' : ''}`}
                aria-pressed={tool === item.id}
                onClick={() => setTool(item.id)}
              >
                <item.icon size={15} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="tools-bar__divider" aria-hidden="true" />

          <div className="tools-bar__group tools-style-controls">
            <label className="tools-control">
              <span>Fill</span>
              <input
                type="color"
                aria-label="Fill color"
                value={isValidHexColor(activeFill) && activeFill !== 'transparent' ? activeFill : '#dbeafe'}
                disabled={selectedShape?.type === 'line'}
                onChange={(e) => applyStyle({ fill: e.target.value })}
              />
            </label>
            <label className="tools-control">
              <span>Stroke</span>
              <input
                type="color"
                aria-label="Stroke color"
                value={isValidHexColor(activeStroke) && activeStroke !== 'transparent' ? activeStroke : '#1f4fd6'}
                onChange={(e) => applyStyle({ stroke: e.target.value })}
              />
            </label>
            <label className="tools-control">
              <span>Width</span>
              <input
                type="number"
                className="input tools-width-input"
                aria-label="Stroke width"
                min={0}
                max={24}
                value={activeStrokeWidth}
                onChange={(e) => applyStyle({ strokeWidth: clampStrokeWidth(e.target.value, activeStrokeWidth) })}
              />
            </label>
          </div>

          <div className="tools-bar__spacer" />

          <div className="tools-bar__group">
            <Button variant="ghost-danger" size="sm" icon={Trash2} disabled={!selectedId} onClick={removeSelected}>
              Delete
            </Button>
            <Button variant="ghost" size="sm" icon={Eraser} disabled={shapes.length === 0} onClick={clearCanvas}>
              Clear
            </Button>
          </div>
        </div>

        {statusError ? <p className="form__error" role="alert">{statusError}</p> : null}

        <div className="tools-stage">
          <svg
            ref={svgRef}
            className={`tools-canvas tools-canvas--${tool}`}
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            role="img"
            aria-label="Shape drawing canvas"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerUp}
          >
            <defs>
              <pattern id="tools-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width={CANVAS_W} height={CANVAS_H} fill="url(#tools-grid)" pointerEvents="none" />
            {shapes.map((shape) => renderShape(shape))}
            {previewShape ? renderShape(previewShape, true) : null}
            {renderSelectionHandles()}
          </svg>
          {!loading && shapes.length === 0 && !draft ? (
            <p className="tools-stage__empty" aria-hidden="true">
              Pick a shape above, then click and drag on the canvas to draw.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  )
}
