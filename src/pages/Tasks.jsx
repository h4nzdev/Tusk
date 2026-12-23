import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, ChevronUp, CircleCheck, Maximize2, Minimize2, Plus, RotateCcw, Search, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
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
import { Avatar, Badge, Button, ConfirmModal, EmptyState, Segmented, Select } from '../components/ui'
import { TaskDialog, TaskRow, TaskStatusSelect } from '../components/TaskParts'

function BoardCard({ task, project, onOpen, onStatusChange }) {
  const { profile, deleteTask } = useApp()
  const [expanded, setExpanded] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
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
        <span className="board-card__badges">
          <Badge tone={PRIORITY_TONE[task.priority]} className="board-card__prio">{task.priority}</Badge>
          {milestone ? (
            <Badge tone="blue" className="board-card__milestone" title={milestone.label}>
              {milestone.label}
            </Badge>
          ) : null}
          {expanded && project?.client ? <span className="board-card__project">{project.client}</span> : null}
        </span>
        <span className="board-card__actions">
          {confirmingDelete ? (
            <>
              <button
                type="button"
                className="board-card__toggle"
                style={{ color: 'var(--red, #dc2626)', fontWeight: 700, fontSize: 11, width: 'auto', padding: '0 6px' }}
                onClick={(event) => {
                  event.stopPropagation()
                  deleteTask(task.id)
                }}
              >
                Delete?
              </button>
              <button
                type="button"
                className="board-card__toggle"
                style={{ fontSize: 11, width: 'auto', padding: '0 5px' }}
                onClick={(event) => {
                  event.stopPropagation()
                  setConfirmingDelete(false)
                }}
              >
                No
              </button>
            </>
          ) : (
            <button
              type="button"
              className="board-card__toggle"
              title={`Delete ${task.title}`}
              aria-label={`Delete ${task.title}`}
              onClick={(event) => {
                event.stopPropagation()
                setConfirmingDelete(true)
              }}
            >
              <Trash2 size={12} aria-hidden="true" />
            </button>
          )}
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
        </span>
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
  const { tasks, projects, updateTask, deleteTasks } = useApp()
  const { query, navigate, setQuery } = useRouter()
  const [selectedIds, setSelectedIds] = useState([])
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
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
  const view = query.view === 'board' ? 'board' : 'list'
  const setView = (next) => setQuery({ view: next })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [dialogProjectId, setDialogProjectId] = useState(null)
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

  const validTaskIdSet = useMemo(() => new Set(tasks.map((t) => t.id)), [tasks])
  const activeSelectedIds = useMemo(
    () => selectedIds.filter((id) => validTaskIdSet.has(id)),
    [selectedIds, validTaskIdSet],
  )
  const selectedSet = useMemo(() => new Set(activeSelectedIds), [activeSelectedIds])
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((task) => selectedSet.has(task.id))

  const toggleSelectOne = (id) => {
    setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }

  const toggleSelectGroup = (groupItems) => {
    const ids = groupItems.map((t) => t.id)
    const allChecked = ids.length > 0 && ids.every((id) => selectedSet.has(id))
    setSelectedIds((cur) => {
      if (allChecked) {
        const remove = new Set(ids)
        return cur.filter((id) => !remove.has(id))
      }
      return Array.from(new Set([...cur, ...ids]))
    })
  }

  const handleConfirmBulkDelete = async () => {
    if (!activeSelectedIds.length || bulkDeleting) return
    setBulkDeleting(true)
    const ok = await deleteTasks(activeSelectedIds)
    setBulkDeleting(false)
    if (ok) {
      setSelectedIds([])
      setConfirmBulkDelete(false)
    }
  }

  const openNew = (projectId = null) => {
    setEditing(null)
    setDialogProjectId(typeof projectId === 'string' ? projectId : null)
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
    const task = id ? tasks.find((item) => item.id === id) : null
    if (task && task.status !== status) changeStatus(task, status)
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
          <div className="result-count result-count--inline" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {view === 'list' && filtered.length > 0 ? (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontWeight: 600, color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={() => toggleSelectGroup(filtered)}
                  style={{ width: 15, height: 15, accentColor: 'var(--blue)', cursor: 'pointer' }}
                />
                <span>Check all ({filtered.length})</span>
              </label>
            ) : null}
            {activeSelectedIds.length > 0 ? (
              <>
                <Badge tone="blue">{activeSelectedIds.length} selected</Badge>
                <Button
                  variant="ghost-danger"
                  size="sm"
                  icon={Trash2}
                  onClick={() => setConfirmBulkDelete(true)}
                >
                  Delete selected ({activeSelectedIds.length})
                </Button>
                <button type="button" className="link-btn" onClick={() => setSelectedIds([])}>
                  Unselect
                </button>
              </>
            ) : null}
            <span>
              {counts.total} shown{counts.overdue ? ` · ${counts.overdue} overdue` : ''}
            </span>
            {counts.total !== tasks.length || statusFilter !== 'All' || projectFilter !== 'all' || priorityFilter !== 'All' || search ? (
              <button type="button" className="link-btn" onClick={clearFilters}>Clear</button>
            ) : null}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        tasks.length === 0 && projects.length > 0 ? (
          <section className="tasks-empty-card" aria-label="Select a project to add tasks">
            <div className="tasks-empty-card__head">
              <div className="empty-state__icon" aria-hidden="true">
                <CircleCheck size={22} />
              </div>
              <h2 className="empty-state__title">No tasks yet</h2>
              <p className="empty-state__desc">
                Select a project below to add your first task.
              </p>
            </div>
            <ul className="tasks-empty-projects">
              {projects.map((project) => {
                const isSelected = projectFilter === project.id
                const initials = (project.name || 'PR').slice(0, 2).toUpperCase()
                const milestoneCount = Array.isArray(project.milestones) ? project.milestones.length : 0
                return (
                  <li key={project.id} className={`tasks-empty-proj ${isSelected ? 'is-selected' : ''}`}>
                    <button
                      type="button"
                      className="tasks-empty-proj__select"
                      onClick={() => setProjectFilter(isSelected ? 'all' : project.id)}
                      aria-pressed={isSelected}
                    >
                      <span className="tasks-empty-proj__mark" aria-hidden="true">
                        {project.logo ? <img src={project.logo} alt="" /> : initials}
                      </span>
                      <span className="tasks-empty-proj__body">
                        <span className="tasks-empty-proj__title-row">
                          <span className="tasks-empty-proj__name">{project.name}</span>
                          {project.category ? <Badge tone="blue">{project.category}</Badge> : null}
                        </span>
                        <span className="tasks-empty-proj__meta">
                          {[
                            project.client || null,
                            `${milestoneCount} ${milestoneCount === 1 ? 'milestone' : 'milestones'}`,
                          ].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </button>
                    <Button variant="primary" size="sm" icon={Plus} onClick={() => openNew(project.id)}>
                      Add task
                    </Button>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : (
          <EmptyState
            icon={CircleCheck}
            title={tasks.length === 0 ? 'No tasks yet' : 'No tasks match'}
            description={
              tasks.length === 0
                ? 'Create a project first, then add your first task.'
                : 'Try clearing the filters or add a task to this project.'
            }
            action={
              tasks.length === 0 ? (
                <Button variant="primary" onClick={() => navigate('/projects/new')}>Create a project</Button>
              ) : (
                <div className="tasks-empty-actions">
                  {projectFilter !== 'all' ? (
                    <Button variant="primary" icon={Plus} onClick={() => openNew(projectFilter)}>Add task</Button>
                  ) : null}
                  <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
                </div>
              )
            }
          />
        )
      ) : view === 'list' ? (
        <div className="task-groups" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          {(() => {
            const visibleProjects = projects.filter((p) => filtered.some((t) => t.projectId === p.id))
            const orphanTasks = filtered.filter((t) => !projects.some((p) => p.id === t.projectId))
            const sections = [
              ...visibleProjects.map((project) => ({ project, items: filtered.filter((t) => t.projectId === project.id) })),
              ...(orphanTasks.length ? [{ project: { id: '__other__', name: 'Other tasks', client: '', milestones: [] }, items: orphanTasks }] : []),
            ]
            return sections.map(({ project, items: projectTasks }) => {
              const list = Array.isArray(project.milestones) ? project.milestones : []
              const knownIds = new Set(list.map((m) => m.id))
              const groups = []
              for (const m of list) {
                const mItems = sortByDue(projectTasks.filter((t) => t.milestoneId === m.id))
                if (mItems.length) {
                  groups.push({ key: `${project.id}:${m.id}`, title: m.label, tone: m.done ? 'green' : 'blue', items: mItems })
                }
              }
              const general = sortByDue(projectTasks.filter((t) => !t.milestoneId || !knownIds.has(t.milestoneId)))
              if (general.length) {
                groups.push({ key: `${project.id}:__general__`, title: 'General', tone: 'gray', items: general })
              }
              const allProjectChecked = projectTasks.length > 0 && projectTasks.every((t) => selectedSet.has(t.id))
              return (
                <div key={project.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingBottom: 6, borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="checkbox"
                        checked={allProjectChecked}
                        onChange={() => toggleSelectGroup(projectTasks)}
                        aria-label={`Select all tasks in ${project.name}`}
                        title={`Select all tasks in ${project.name}`}
                        style={{ width: 15, height: 15, accentColor: 'var(--blue)', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{project.name}</span>
                      {project.client ? <span className="muted" style={{ fontSize: 12.5 }}>· {project.client}</span> : null}
                      <Badge tone="blue">{projectTasks.length}</Badge>
                    </div>
                    {project.id !== '__other__' ? (
                      <Button variant="ghost" size="sm" icon={Plus} onClick={() => openNew(project.id)}>
                        Add task
                      </Button>
                    ) : null}
                  </div>
                  {groups.map((group) => {
                    const allGroupChecked = group.items.length > 0 && group.items.every((t) => selectedSet.has(t.id))
                    return (
                    <section className="task-group" key={group.key}>
                      <header className="task-group__head">
                        <input
                          type="checkbox"
                          checked={allGroupChecked}
                          onChange={() => toggleSelectGroup(group.items)}
                          aria-label={`Select all tasks in ${group.title}`}
                          title={`Select all tasks in ${group.title}`}
                          style={{ width: 14, height: 14, accentColor: 'var(--blue)', cursor: 'pointer' }}
                        />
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
                                project={projects.find((item) => item.id === task.projectId)}
                                onOpen={openTask}
                                onStatusChange={changeStatus}
                                selectable
                                selected={selectedSet.has(task.id)}
                                onToggleSelect={toggleSelectOne}
                              />
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    </section>
                    )
                  })}
                </div>
              )
            })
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
            style={{ transform: `translate(${boardPan.x}px, ${boardPan.y}px) scale(${boardZoom})`, display: 'flex', flexDirection: 'column', gap: 28 }}
          >
            {(() => {
              const visibleProjects = projects.filter((p) => filtered.some((t) => t.projectId === p.id))
              const orphanTasks = filtered.filter((t) => !projects.some((p) => p.id === t.projectId))
              const lanes = [
                ...visibleProjects.map((project) => ({
                  project,
                  items: filtered.filter((t) => t.projectId === project.id),
                })),
                ...(orphanTasks.length
                  ? [{ project: { id: '__other__', name: 'Other tasks', client: '' }, items: orphanTasks }]
                  : []),
              ]
              return lanes.map(({ project, items: projectTasks }) => (
                <div key={project.id} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                      alignSelf: 'flex-start',
                      padding: '6px 12px',
                      borderRadius: 999,
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      boxShadow: 'var(--shadow-sm)',
                    }}
                  >
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{project.name}</span>
                    {project.client ? <span className="muted" style={{ fontSize: 12 }}>· {project.client}</span> : null}
                    <Badge tone="blue">{projectTasks.length}</Badge>
                    {project.id !== '__other__' ? (
                      <button
                        type="button"
                        className="milestone__add-task"
                        onClick={() => openNew(project.id)}
                      >
                        <Plus size={11} aria-hidden="true" /> Add task
                      </button>
                    ) : null}
                  </div>
                  {(() => {
                    const milestoneList = Array.isArray(project.milestones) ? project.milestones : []
                    const knownIds = new Set(milestoneList.map((m) => m.id))
                    const lanes = [
                      ...milestoneList.map((m) => ({
                        id: m.id,
                        label: m.label,
                        done: Boolean(m.done),
                        items: projectTasks.filter((t) => t.milestoneId === m.id),
                      })),
                      {
                        id: '__general__',
                        label: 'General',
                        done: false,
                        items: projectTasks.filter((t) => !t.milestoneId || !knownIds.has(t.milestoneId)),
                      },
                    ].filter((lane) => lane.items.length > 0)
                    return lanes.map((lane) => (
                      <div key={lane.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingLeft: 10, borderLeft: `2px solid ${lane.done ? 'var(--green, #16a34a)' : 'var(--border)'}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className={`status-dot status-dot--${lane.done ? 'green' : lane.id === '__general__' ? 'gray' : 'blue'}`} aria-hidden="true" />
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>{lane.label}</span>
                          <span className="board-col__count">
                            {lane.items.filter((t) => t.status === 'Completed').length}/{lane.items.length}
                          </span>
                          {lane.done ? <Badge tone="green">Milestone complete</Badge> : null}
                        </div>
                  <div className="board">
                    {taskStatuses.map((status) => {
                      const colKey = `${project.id}:${lane.id}:${status}`
                      const group = sortByDue(lane.items.filter((task) => task.status === status))
                      return (
                        <section
                          key={colKey}
                          className={`board-col ${dragOver === colKey ? 'is-drag-over' : ''}`}
                          onDragOver={(event) => {
                            event.preventDefault()
                            setDragOver(colKey)
                          }}
                          onDragLeave={() => setDragOver((current) => (current === colKey ? null : current))}
                          onDrop={drop(status)}
                          aria-label={`${project.name} ${status} column`}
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
                                project={projects.find((item) => item.id === task.projectId)}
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
                    ))
                  })()}
                </div>
              ))
            })()}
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

      <ConfirmModal
        open={confirmBulkDelete}
        onClose={() => { if (!bulkDeleting) setConfirmBulkDelete(false) }}
        onConfirm={handleConfirmBulkDelete}
        title={`Delete ${activeSelectedIds.length} selected task${activeSelectedIds.length === 1 ? '' : 's'}?`}
        description="This will permanently remove all selected tasks from your workspace and live Client Portal."
        confirmLabel={bulkDeleting ? 'Deleting…' : `Delete ${activeSelectedIds.length} task${activeSelectedIds.length === 1 ? '' : 's'}`}
        confirmIcon={Trash2}
      />

      <TaskDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false)
          setDialogProjectId(null)
        }}
        task={editing}
        defaultProjectId={
          dialogProjectId ??
          (projectFilter === 'all' ? (query.project ?? tasks[0]?.projectId ?? projects[0]?.id) : projectFilter)
        }
      />
    </div>
  )
}
