import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CircleCheck, Plus, Search } from 'lucide-react'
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
  const person = assignee(task.assignee, profile)
  const overdue = isOverdue(task.due, task.status)
  return (
    <motion.article
      layout
      layoutId={`board-${task.id}`}
      className="board-card"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/tusk-task', task.id)
        event.dataTransfer.effectAllowed = 'move'
      }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
    >
      <div className="board-card__head">
        <span className="board-card__project">{project?.client}</span>
        <Badge tone={PRIORITY_TONE[task.priority]}>{task.priority}</Badge>
      </div>
      <button type="button" className="board-card__title-btn" onClick={() => onOpen(task)}>
        <h3 className="board-card__title">{task.title}</h3>
      </button>
      <div className="board-card__tags">
        {task.github ? (
          <span className="tag tag--mono"><GithubIcon size={11} aria-hidden="true" />{task.github.ref}</span>
        ) : null}
        {task.labels?.slice(0, 2).map((label) => (
          <span className="tag tag--muted" key={label}>{label}</span>
        ))}
      </div>
      <footer className="board-card__foot">
        <span className={`board-card__due ${overdue ? 'is-overdue' : ''}`}>{overdue ? `Overdue · ${formatDue(task.due)}` : formatDue(task.due)}</span>
        <Avatar person={person} size={22} />
      </footer>
      <div className="board-card__status">
        <TaskStatusSelect task={task} onChange={(status) => onStatusChange(task, status)} compact />
      </div>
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
            {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} in this workspace. Changes are saved in this browser.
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
          {taskStatuses.map((status) => {
            const group = sortByDue(filtered.filter((task) => task.status === status))
            if (!group.length) return null
            return (
              <section className="task-group" key={status}>
                <header className="task-group__head">
                  <span className={`status-dot status-dot--${STATUS_TONE[status]}`} aria-hidden="true" />
                  <h2 className="task-group__title">{status}</h2>
                  <span className="task-group__count">{group.length}</span>
                </header>
                <div className="task-group__rows">
                  <AnimatePresence initial={false}>
                    {group.map((task) => (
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
            )
          })}
        </div>
      ) : (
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
