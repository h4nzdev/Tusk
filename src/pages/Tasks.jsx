import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, ChevronUp, CircleCheck, Maximize2, Minimize2, Plus, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react'
import { GithubIcon } from '../components/GithubIcon.jsx'

import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import {
  assignee,
  formatDue,
  isOverdue,
  PRIORITY_TONE,
  sortByDue,
  STATUS_TONE,
  taskStatuses,
} from '../lib/derive'
import { Avatar, Badge, Button, EmptyState, Segmented, Select } from '../components/ui'
import { TaskDialog, TaskRow, TaskStatusSelect } from '../components/TaskParts'

function BoardCard({ task, project, onOpen, onStatusChange }) {
  const { profile } = useApp()
  const [expanded, setExpanded] = useState(false)
  const person = assignee(task.assignee, profile)
  const overdue = isOverdue(task.due, task.status)
  const milestone = project?.milestones?.find((m) => m.id === task.milestoneId) ?? null
  return (
    <motion.article
      layout
      layoutId={`board-${task.id}`}
      className={`board-card ${expanded ? 'is-expanded' : 'is-compact'}`}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/tusk-task', task.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
    >
      <div className="board-card__head">
        <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
        {milestone ? <Badge tone="blue">{milestone.label}</Badge> : null}
        {expanded && project?.client ? <span className="board-card__project">{project.client}</span> : null}
        <button
          type="button"
          className="board-card__toggle"
          onClick={(event) => {
            event.stopPropagation()
            setExpanded((value) => !value)
          }}
          aria-expanded={expanded}
          aria-label={expanded ? `Minimize ${task.title}` : `Expand ${task.title}`}
        >
          {expanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
        </button>
      </div>
      <button type="button" className="board-card__title-btn" onClick={() => onOpen(task)}>
        <h3 className="board-card__title">{task.title}</h3>
      </button>
      {expanded ? (
        <>
          {(task.github || task.labels?.length) ? (
            <div className="board-card__tags">
              {task.github ? (
                <span className="tag tag--mono"><GithubIcon size={11} aria-hidden="true" />{task.github.ref}</span>
              ) : null}
              {task.labels?.slice(0, 2).map((label) => (
                <span className="tag tag--muted" key={label}>{label}</span>
              ))}
            </div>
          ) : null}
          <footer className="board-card__foot">
            <span className={`board-card__due ${overdue ? 'is-overdue' : ''}`}>{overdue ? `Overdue · ${formatDue(task.due)}` : formatDue(task.due)}</span>
            <Avatar person={person} size={20} />
          </footer>
          <div className="board-card__status">
            <TaskStatusSelect task={task} onChange={(status) => onStatusChange(task, status)} compact />
          </div>
        </>
      ) : null}
    </motion.article>
  )
}

export function Tasks() {
  const { tasks, projects, updateTask, profile } = useApp()
  const { query, navigate } = useRouter()
  const [search, setSearch] = useState(query.search ?? '')
  const [projectFilter, setProjectFilter] = useState(query.project ?? 'all')
  const [statusFilter, setStatusFilter] = useState(
    query.status === 'overdue'
      ? 'Overdue'
      : taskStatuses.includes(query.status)
        ? query.status
        : 'All',
  )
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [view, setView] = useState('list')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [dragOver, setDragOver] = useState(null)
  const [boardZoom, setBoardZoom] = useState(1)
  const [boardPan, setBoardPan] = useState({ x: 0, y: 0 })
  const [isPanning, setIsPanning] = useState(false)
  const [boardFullscreen, setBoardFullscreen] = useState(false)
  const panStartRef = useRef(null)
  const canvasRef = useRef(null)

  const clampZoom = (next) => Math.round(Math.min(1.5, Math.max(0.5, next)) * 100) / 100
  const resetBoardView = () => {
    setBoardZoom(1)
    setBoardPan({ x: 0, y: 0 })
  }

  useEffect(() => {
    const el = canvasRef.current
    if (!el || view !== 'board') return undefined
    const onWheel = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return
      event.preventDefault()
      setBoardZoom((z) => clampZoom(z + (event.deltaY < 0 ? 0.1 : -0.1)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [view, boardFullscreen])

  useEffect(() => {
    if (!boardFullscreen) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setBoardFullscreen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [boardFullscreen])

  const onCanvasMouseDown = (event) => {
    if (event.button !== 0) return
    if (event.target.closest('.board-card, button, input, select, a, .board-controls')) return
    panStartRef.current = { x: event.clientX - boardPan.x, y: event.clientY - boardPan.y }
    setIsPanning(true)
  }

  const onCanvasMouseMove = (event) => {
    if (!panStartRef.current) return
    setBoardPan({
      x: event.clientX - panStartRef.current.x,
      y: event.clientY - panStartRef.current.y,
    })
  }

  const endPan = () => {
    panStartRef.current = null
    setIsPanning(false)
  }

  useEffect(() => {
    setSearch(query.search ?? '')
    if (query.status === 'overdue') setStatusFilter('Overdue')
    else if (taskStatuses.includes(query.status)) setStatusFilter(query.status)
    if (query.project) setProjectFilter(query.project)
  }, [query.search, query.status, query.project])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return tasks.filter((task) => {
      const project = projects.find((item) => item.id === task.projectId)
      const matchesTerm =
        !term ||
        `${task.title} ${task.description} ${task.labels?.join(' ')}`.toLowerCase().includes(term) ||
        project?.name.toLowerCase().includes(term)
      const matchesProject = projectFilter === 'all' || task.projectId === projectFilter
      const matchesStatus =
        statusFilter === 'All'
          ? true
          : statusFilter === 'Overdue'
            ? isOverdue(task.due, task.status)
            : task.status === statusFilter
      const matchesPriority = priorityFilter === 'All' || task.priority === priorityFilter
      return matchesTerm && matchesProject && matchesStatus && matchesPriority
    })
  }, [tasks, projects, search, projectFilter, statusFilter, priorityFilter])

  const counts = {
    total: filtered.length,
    overdue: filtered.filter((task) => isOverdue(task.due, task.status)).length,
  }

  const openNew = () => {
    setEditing(null)
    setDialogOpen(true)
  }
  const openTask = (task) => {
    navigate(task.projectId ? `/projects/${task.projectId}/tasks/${task.id}` : `/tasks/${task.id}`)
  }
  const changeStatus = (task, status) => updateTask(task.id, { status })

  const drop = (status) => (event) => {
    event.preventDefault()
    const id = event.dataTransfer.getData('text/tusk-task')
    setDragOver(null)
    if (id) changeStatus(tasks.find((task) => task.id === id), status)
  }

  const clearFilters = () => {
    setSearch('')
    setProjectFilter('all')
    setStatusFilter('All')
    setPriorityFilter('All')
    if (query.status || query.search) navigate('/tasks')
  }

  return (
    <div className="page">
      <header className="page-head">
        <div className="page-head__text">
          <p className="eyebrow">Delivery</p>
          <h1 className="page-title">Tasks</h1>
          <p className="page-head__desc">
            {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} in this workspace.
          </p>
        </div>
        <div className="page-head__actions">
          <Segmented
            label="Task view"
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: 'List' },
              { value: 'board', label: 'Board' },
            ]}
          />
          <Button variant="primary" icon={Plus} onClick={openNew}>New task</Button>
        </div>
      </header>

      <div className="toolbar toolbar--stack">
        <div className="toolbar__row">
          <label className="search-field search-field--grow">
            <Search size={15} aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tasks, labels or projects"
              aria-label="Search tasks"
            />
            {search ? (
              <button type="button" className="search-field__clear" onClick={() => setSearch('')} aria-label="Clear search">×</button>
            ) : null}
          </label>
          <Select
            value={projectFilter}
            onChange={setProjectFilter}
            options={[
              { value: 'all', label: 'All projects' },
              ...projects.map((project) => ({ value: project.id, label: project.name })),
            ]}
            aria-label="Filter by project"
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'All', label: 'Any status' },
              ...taskStatuses.map((status) => ({ value: status, label: status })),
              { value: 'Overdue', label: 'Overdue only' },
            ]}
            aria-label="Filter by status"
          />
          <Select
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={[
              { value: 'All', label: 'Any priority' },
              ...['Low', 'Medium', 'High', 'Urgent'].map((priority) => ({ value: priority, label: priority })),
            ]}
            aria-label="Filter by priority"
          />
        </div>
        <div className="toolbar__row toolbar__row--between">
          <div className="filter-chips" role="group" aria-label="Quick status filters">
            {['All', ...taskStatuses, 'Overdue'].map((item) => (
              <button
                key={item}
                type="button"
                className={`chip ${statusFilter === item ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(item)}
                aria-pressed={statusFilter === item}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="result-count result-count--inline">
            {counts.total} shown{counts.overdue ? ` · ${counts.overdue} overdue` : ''}
            {counts.total !== tasks.length || statusFilter !== 'All' || projectFilter !== 'all' || priorityFilter !== 'All' || search ? (
              <button type="button" className="link-btn" onClick={clearFilters}>Clear</button>
            ) : null}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CircleCheck}
          title={tasks.length === 0 ? 'No tasks yet' : 'No tasks match'}
          description={tasks.length === 0 ? 'Create a project first, then add your first task.' : 'Try clearing the filters or search for something else.'}
          action={tasks.length === 0 ? (<Button variant="primary" onClick={() => navigate('/projects')}>Create a project</Button>) : (<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>)}
        />
      ) : view === 'list' ? (
        <div className="task-groups">
          {(() => {
            const multiProject = projects.length > 1
            const knownPairs = new Set()
            const groups = []
            for (const project of projects) {
              const list = Array.isArray(project.milestones) ? project.milestones : []
              for (const m of list) {
                const key = `${project.id}:${m.id}`
                knownPairs.add(key)
                const items = sortByDue(filtered.filter((t) => t.projectId === project.id && t.milestoneId === m.id))
                if (items.length) {
                  groups.push({
                    key,
                    title: multiProject ? `${m.label} · ${project.name}` : m.label,
                    tone: m.done ? 'green' : 'blue',
                    items,
                  })
                }
              }
            }
            const general = sortByDue(
              filtered.filter((t) => !t.milestoneId || !knownPairs.has(`${t.projectId}:${t.milestoneId}`)),
            )
            if (general.length) {
              groups.push({ key: '__general__', title: 'General', tone: 'gray', items: general })
            }
            return groups.map((group) => (
              <section className="task-group" key={group.key}>
                <header className="task-group__head">
                  <span className={`status-dot status-dot--${group.tone}`} aria-hidden="true" />
                  <h2 className="task-group__title">{group.title}</h2>
                  <span className="task-group__count">{group.items.length}</span>
                </header>
                <div className="task-group__rows">
                  <AnimatePresence initial={false}>
                    {group.items.map((task) => (
                      <motion.div
                        key={task.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.99 }}
                      >
                        <TaskRow
                          task={task}
                          project={projects.find((project) => project.id === task.projectId)}
                          onOpen={openTask}
                          onStatusChange={changeStatus}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </section>
            ))
          })()}
        </div>
      ) : (
        <div
          ref={canvasRef}
          className={`board-canvas ${isPanning ? 'is-panning' : ''} ${boardFullscreen ? 'is-fullscreen' : ''}`}
          onMouseDown={onCanvasMouseDown}
          onMouseMove={onCanvasMouseMove}
          onMouseUp={endPan}
          onMouseLeave={endPan}
        >
          {boardFullscreen ? (
            <div className="board-fs-title">
              <span className="board-fs-title__name">
                {projectFilter !== 'all'
                  ? (projects.find((p) => p.id === projectFilter)?.name || 'Project')
                  : projects.length === 1
                    ? projects[0].name
                    : 'All projects'}
              </span>
              <span className="board-fs-title__sep" aria-hidden="true">·</span>
              <span className="board-fs-title__sub">Tasks Board</span>
              <span className="board-fs-title__count tabular">{filtered.length}</span>
            </div>
          ) : null}
          <div
            className="board-viewport"
            style={{ transform: `translate(${boardPan.x}px, ${boardPan.y}px) scale(${boardZoom})` }}
          >
            <div className="board">
              {taskStatuses.map((status) => {
                const group = sortByDue(filtered.filter((task) => task.status === status))
                return (
                  <section
                    key={status}
                    className={`board-col ${dragOver === status ? 'is-drag-over' : ''}`}
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragOver(status)
                    }}
                    onDragLeave={() => setDragOver((current) => (current === status ? null : current))}
                    onDrop={drop(status)}
                    aria-label={`${status} column`}
                  >
                    <header className="board-col__head">
                      <span className={`status-dot status-dot--${STATUS_TONE[status]}`} aria-hidden="true" />
                      <h2 className="board-col__title">{status}</h2>
                      <span className="board-col__count">{group.length}</span>
                    </header>
                    <div className="board-col__body">
                      {group.map((task) => (
                        <BoardCard
                          key={task.id}
                          task={task}
                          project={projects.find((project) => project.id === task.projectId)}
                          onOpen={openTask}
                          onStatusChange={changeStatus}
                        />
                      ))}
                      {group.length === 0 ? (
                        <p className="board-col__empty">Drop a task here</p>
                      ) : null}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>

          <div className="board-controls" role="toolbar" aria-label="Board workspace controls">
            <button
              type="button"
              className="board-controls__btn"
              onClick={() => setBoardZoom((z) => clampZoom(z - 0.1))}
              disabled={boardZoom <= 0.5}
              aria-label="Zoom out"
              title="Zoom out (Ctrl + scroll)"
            >
              <ZoomOut size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="board-controls__pct tabular"
              onClick={resetBoardView}
              title="Reset zoom and position"
            >
              {Math.round(boardZoom * 100)}%
            </button>
            <button
              type="button"
              className="board-controls__btn"
              onClick={() => setBoardZoom((z) => clampZoom(z + 0.1))}
              disabled={boardZoom >= 1.5}
              aria-label="Zoom in"
              title="Zoom in (Ctrl + scroll)"
            >
              <ZoomIn size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="board-controls__btn"
              onClick={resetBoardView}
              aria-label="Reset view"
              title="Reset view"
            >
              <RotateCcw size={13} aria-hidden="true" />
            </button>
            <span className="board-controls__sep" aria-hidden="true" />
            <button
              type="button"
              className="board-controls__btn"
              onClick={() => setBoardFullscreen((value) => !value)}
              aria-label={boardFullscreen ? 'Exit full screen' : 'Full screen view'}
              title={boardFullscreen ? 'Exit full screen (Esc)' : 'Full screen view'}
            >
              {boardFullscreen ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
            </button>
          </div>
        </div>
      )}

      <p className="page-footnote">
        <GithubIcon size={13} aria-hidden="true" /> GitHub references are stored as plain labels — no repository data is fetched.
      </p>

      <TaskDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        task={editing}
        defaultProjectId={projectFilter === 'all' ? (query.project ?? tasks[0]?.projectId) : projectFilter}
      />
    </div>
  )
}
