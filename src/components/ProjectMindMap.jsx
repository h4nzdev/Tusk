import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { GithubIcon } from './GithubIcon.jsx'
import { Badge, Button, Select } from './ui'

const COL_W = 176
const COL_GAP = 18
const STEP_X = COL_W + COL_GAP
const ZOOM_TICKS = [0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3]

function clampZoom(value) {
  return Math.round(Math.min(1.3, Math.max(0.6, value)) * 100) / 100
}

export function ProjectMindMap({
  projects = [],
  tasks = [],
  updates = [],
  fillHeight = false,
  readOnly = false,
  onToggleMilestone,
  onAddTask,
  onOpenTask,
  onOpenProject,
  onNewUpdate,
}) {
  const [activeProjectId, setActiveProjectId] = useState(() => {
    const first = projects.find((p) => p.status !== 'Completed') || projects[0]
    return first?.id || ''
  })

  useEffect(() => {
    if (!projects.length) return
    if (!projects.some((p) => p.id === activeProjectId)) {
      const first = projects.find((p) => p.status !== 'Completed') || projects[0]
      setActiveProjectId(first?.id || '')
    }
  }, [projects, activeProjectId])

  const project = projects.find((p) => p.id === activeProjectId) || projects[0] || null
  const milestones = useMemo(
    () => (Array.isArray(project?.milestones) ? project.milestones : []),
    [project?.milestones],
  )
  const projectTasks = useMemo(
    () => (project ? tasks.filter((t) => t.projectId === project.id) : []),
    [tasks, project],
  )
  const publishedUpdates = useMemo(
    () =>
      project
        ? updates
            .filter((u) => u.projectId === project.id && u.status === 'published')
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
            .slice(0, 3)
        : [],
    [updates, project],
  )

  const [selectedId, setSelectedId] = useState('')
  const [zoom, setZoom] = useState(0.95)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const panStartRef = useRef(null)
  const stageRef = useRef(null)

  useEffect(() => {
    const firstOpen = milestones.find((m) => !m.done)
    setSelectedId(firstOpen?.id || milestones[0]?.id || '')
    setPan({ x: 0, y: 0 })
  }, [project?.id, milestones])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return undefined
    const onWheel = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      setZoom((z) => clampZoom(z + (event.deltaY < 0 ? 0.05 : -0.05)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [fullscreen])

  useEffect(() => {
    if (!fullscreen) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  const items = useMemo(() => {
    const firstOpenIndex = milestones.findIndex((m) => !m.done)
    return milestones.map((milestone, index) => {
      const linked = projectTasks.filter((t) => t.milestoneId === milestone.id)
      const doneTasks = linked.filter((t) => t.status === 'Completed').length
      const isDone = Boolean(milestone.done)
      const isCurrent = !isDone && index === firstOpenIndex
      const percent = isDone ? 100 : linked.length ? Math.round((doneTasks / linked.length) * 100) : 0
      return {
        ...milestone,
        step: String(index + 1).padStart(2, '0'),
        linked,
        doneTasks,
        isDone,
        isCurrent,
        state: isDone ? 'done' : isCurrent ? 'current' : linked.length > 0 ? 'active' : 'upcoming',
        percent,
      }
    })
  }, [milestones, projectTasks])

  if (!project || items.length === 0) return null

  const completedCount = items.filter((m) => m.isDone).length
  const overallPercent = Math.round((completedCount / items.length) * 100)
  const allDone = completedCount === items.length
  const selected = items.find((m) => m.id === selectedId) || items[0] || null

  // Tree geometry
  const rowWidth = items.length * STEP_X - COL_GAP
  const treeWidth = Math.max(660, rowWidth + 48)
  const centerX = treeWidth / 2
  const startX = (treeWidth - rowWidth) / 2

  const releaseCount = Math.max(1, publishedUpdates.length)
  const releaseSpan = releaseCount * 204 - 24
  const releaseStartX = (treeWidth - releaseSpan) / 2

  const releaseY = 18
  const releaseBottomY = 80
  const hubTopY = 136
  const hubBottomY = 204
  const milestoneTopY = 266

  const onStageMouseDown = (event) => {
    if (event.button !== 0) return
    if (event.target.closest('button, a, input, select')) return
    panStartRef.current = { x: event.clientX - pan.x, y: event.clientY - pan.y }
    setIsPanning(true)
  }

  const onStageMouseMove = (event) => {
    if (!panStartRef.current) return
    setPan({
      x: event.clientX - panStartRef.current.x,
      y: event.clientY - panStartRef.current.y,
    })
  }

  const endPan = () => {
    panStartRef.current = null
    setIsPanning(false)
  }

  const resetView = () => {
    setZoom(0.95)
    setPan({ x: 0, y: 0 })
  }

  const activeTickIndex = ZOOM_TICKS.reduce(
    (best, val, idx) => (Math.abs(val - zoom) < Math.abs(ZOOM_TICKS[best] - zoom) ? idx : best),
    0,
  )

  const shell = (
    <section
      className={`mindmap-shell ${fillHeight ? 'is-fill' : ''} ${fullscreen ? 'is-fullscreen' : ''}`}
      aria-label="Project mind map"
    >
      <header className="mindmap__head">
        <div className="mindmap__head-left">
          <div className="mindmap__title-row">
            <h2 className="mindmap__title">Project Mind Map</h2>
            <Badge tone={allDone ? 'green' : 'blue'}>{overallPercent}%</Badge>
          </div>
          <p className="mindmap__desc">
            Live map of <strong>{project.name}</strong> — published releases above, milestones and tasks below.
          </p>
        </div>

        <div className="mindmap__head-right">
          {projects.length > 1 ? (
            <Select
              id="mindmap-project-select"
              aria-label="Switch project"
              value={project.id}
              onChange={(val) => setActiveProjectId(val)}
              options={projects.map((p) => ({
                value: p.id,
                label: `${p.name}${p.client ? ` · ${p.client}` : ''}`,
              }))}
            />
          ) : null}
          <button
            type="button"
            className="mindmap__icon-btn"
            onClick={() => setFullscreen((v) => !v)}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen mind map'}
            title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
          >
            {fullscreen ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <div
        ref={stageRef}
        className={`mindmap__viewport ${isPanning ? 'is-panning' : ''}`}
        onMouseDown={onStageMouseDown}
        onMouseMove={onStageMouseMove}
        onMouseUp={endPan}
        onMouseLeave={endPan}
      >
        <div
          className="mindmap__canvas"
          style={{
            width: `${treeWidth}px`,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          {/* Curved SVG Connectors */}
          <svg
            className="mindmap__svg"
            width={treeWidth}
            height={milestoneTopY + 12}
            viewBox={`0 0 ${treeWidth} ${milestoneTopY + 12}`}
            aria-hidden="true"
          >
            {/* Upper release branches */}
            {(publishedUpdates.length ? publishedUpdates : [{ id: '__new__' }]).map((upd, idx) => {
              const rx = releaseStartX + idx * 204 + 90
              const midY = (releaseBottomY + hubTopY) / 2
              const d = `M ${rx} ${releaseBottomY} C ${rx} ${midY}, ${centerX} ${midY}, ${centerX} ${hubTopY}`
              return (
                <path
                  key={upd.id}
                  d={d}
                  className={`mindmap__curve ${publishedUpdates.length ? 'is-release' : 'is-muted'}`}
                />
              )
            })}

            {/* Lower milestone branches */}
            {items.map((item, idx) => {
              const mx = startX + idx * STEP_X + COL_W / 2
              const midY = (hubBottomY + milestoneTopY) / 2
              const d = `M ${centerX} ${hubBottomY} C ${centerX} ${midY}, ${mx} ${midY}, ${mx} ${milestoneTopY}`
              return (
                <path
                  key={item.id}
                  d={d}
                  className={`mindmap__curve mindmap__curve--${item.state}`}
                />
              )
            })}
          </svg>

          {/* Upper Row: Published Releases / Client Updates */}
          <div className="mindmap__releases" style={{ top: `${releaseY}px`, left: `${releaseStartX}px` }}>
            {publishedUpdates.length > 0 ? (
              publishedUpdates.map((upd, idx) => (
                <button
                  key={upd.id}
                  type="button"
                  className="mindmap__release-node"
                  onClick={() => { if (!readOnly) onOpenProject?.(project.id) }}
                  title={upd.summary || upd.title}
                >
                  <span className="mindmap__release-tag">
                    <FileText size={11} aria-hidden="true" /> Release #{publishedUpdates.length - idx}
                  </span>
                  <span className="mindmap__release-title">{upd.title}</span>
                </button>
              ))
            ) : readOnly ? (
              <div className="mindmap__release-node is-cta" style={{ cursor: 'default' }}>
                <span className="mindmap__release-tag">Client updates</span>
                <span className="mindmap__release-title">No releases yet</span>
              </div>
            ) : (
              <button
                type="button"
                className="mindmap__release-node is-cta"
                onClick={() => onNewUpdate?.(project.id)}
              >
                <span className="mindmap__release-plus" aria-hidden="true">
                  <Plus size={12} />
                </span>
                <span className="mindmap__release-tag">Client update</span>
                <span className="mindmap__release-title">Publish Release #1</span>
              </button>
            )}
          </div>

          {/* Center Root Hub: Active Project */}
          <div className="mindmap__hub-pos" style={{ top: `${hubTopY}px`, left: `${centerX}px` }}>
            <button
              type="button"
              className={`mindmap__hub ${allDone ? 'is-done' : ''}`}
              onClick={() => { if (!readOnly) onOpenProject?.(project.id) }}
              style={readOnly ? { cursor: 'default' } : undefined}
            >
              <span className="mindmap__hub-name">{project.name}</span>
              <span className="mindmap__hub-meta">
                {project.repo?.connected ? (
                  <>
                    <GithubIcon size={11} aria-hidden="true" />
                    <span className="mono">{project.repo.name}</span>
                    <span>·</span>
                  </>
                ) : null}
                <span className="tabular">{completedCount}/{items.length} phases</span>
              </span>
            </button>
          </div>

          {/* Lower Row: Milestones + Expandable Tasks */}
          <ol
            className="mindmap__milestones"
            style={{ top: `${milestoneTopY}px`, left: `${startX}px`, gap: `${COL_GAP}px` }}
          >
            {items.map((item) => {
              const isSelected = selected?.id === item.id
              return (
                <li key={item.id} className="mindmap__col" style={{ width: `${COL_W}px` }}>
                  <div className={`mindmap__node mindmap__node--${item.state} ${isSelected ? 'is-selected' : ''}`}>
                    <button
                      type="button"
                      className="mindmap__node-main"
                      onClick={() => setSelectedId(item.id)}
                      aria-pressed={isSelected}
                    >
                      <span className="mindmap__node-top">
                        <span className="mindmap__node-step tabular">
                          {item.isCurrent ? <Sparkles size={10} aria-hidden="true" /> : null}
                          Phase {item.step}
                        </span>
                        {item.isDone ? <CheckCircle2 size={14} className="mindmap__node-check" aria-hidden="true" /> : null}
                      </span>
                      <span className="mindmap__node-title">{item.label}</span>
                      <span className="mindmap__node-track" aria-hidden="true">
                        <span style={{ width: `${item.percent}%` }} />
                      </span>
                      <span className="mindmap__node-sub tabular">
                        {item.isDone
                          ? 'Completed'
                          : item.linked.length
                            ? `${item.doneTasks}/${item.linked.length} tasks`
                            : 'No tasks yet'}
                      </span>
                    </button>

                    {!readOnly ? (
                      <button
                        type="button"
                        className="mindmap__node-plus"
                        onClick={(event) => {
                          event.stopPropagation()
                          onAddTask?.(project.id, item.id)
                        }}
                        aria-label={`Add task to ${item.label}`}
                        title={`Add task to ${item.label}`}
                      >
                        <Plus size={13} strokeWidth={2.6} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  {/* Expanded task leaves for the selected milestone */}
                  {isSelected && item.linked.length > 0 ? (
                    <motion.ul
                      className="mindmap__leaves"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16 }}
                    >
                      {item.linked.slice(0, 5).map((task) => (
                        <li key={task.id}>
                          <button
                            type="button"
                            className={`mindmap__leaf ${task.status === 'Completed' ? 'is-done' : ''}`}
                            onClick={() => onOpenTask?.(task)}
                            style={!onOpenTask ? { cursor: 'default' } : undefined}
                          >
                            <span className="mindmap__leaf-dot" aria-hidden="true" />
                            <span className="mindmap__leaf-title">{task.title}</span>
                            <span className={`mindmap__leaf-priority mindmap__leaf-priority--${String(task.priority || 'Medium').toLowerCase()}`}>
                              {task.priority || 'Medium'}
                            </span>
                          </button>
                        </li>
                      ))}
                      {item.linked.length > 5 ? (
                        <li className="mindmap__leaf-more">+{item.linked.length - 5} more tasks</li>
                      ) : null}
                    </motion.ul>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {/* Bottom bar: Selected Milestone Inspector + Reference-style Zoom Dial */}
      <footer className="mindmap__foot">
        {selected ? (
          <div className="mindmap__selected">
            <span className="mindmap__selected-label">
              <strong>Phase {selected.step}:</strong> {selected.label}
              <span className="mindmap__selected-count tabular">
                · {selected.doneTasks}/{selected.linked.length} tasks
              </span>
            </span>
            {!readOnly ? (
              <div className="mindmap__selected-actions">
                <Button
                  variant={selected.isDone ? 'secondary' : 'primary'}
                  size="sm"
                  icon={CheckCircle2}
                  onClick={() => onToggleMilestone?.(project.id, selected.id)}
                >
                  {selected.isDone ? 'Reopen' : 'Complete'}
                </Button>
                {onOpenProject ? (
                  <Button variant="ghost" size="sm" onClick={() => onOpenProject(project.id)}>
                    Open <ArrowRight size={13} aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mindmap__dial" role="toolbar" aria-label="Mind map zoom controls">
          <button
            type="button"
            className="mindmap__dial-btn"
            onClick={() => setZoom((z) => clampZoom(z - 0.1))}
            disabled={zoom <= 0.6}
            aria-label="Zoom out"
          >
            <Minus size={13} aria-hidden="true" />
          </button>
          <div className="mindmap__ticks" aria-hidden="true">
            {ZOOM_TICKS.map((tick, idx) => (
              <button
                key={tick}
                type="button"
                tabIndex={-1}
                className={`mindmap__tick ${idx === activeTickIndex ? 'is-active' : Math.abs(idx - activeTickIndex) <= 1 ? 'is-near' : ''}`}
                onClick={() => setZoom(tick)}
              />
            ))}
          </div>
          <button
            type="button"
            className="mindmap__dial-btn"
            onClick={() => setZoom((z) => clampZoom(z + 0.1))}
            disabled={zoom >= 1.3}
            aria-label="Zoom in"
          >
            <Plus size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="mindmap__dial-btn"
            onClick={resetView}
            aria-label="Reset zoom and position"
            title="Reset view"
          >
            <RotateCcw size={12} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </section>
  )

  return fullscreen && typeof document !== 'undefined' ? createPortal(shell, document.body) : shell
}
