import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  CircleCheck,
  FileText,
  FolderClosed,
  LayoutGrid,
  Search,
  Share2,
  Sparkles,
  Workflow,
} from 'lucide-react'
import { GithubIcon } from './GithubIcon.jsx'
import { useApp } from '../state/store'
import { Badge } from './ui'

const PAGES = [
  { to: '/overview', label: 'Overview', hint: 'Workspace summary', icon: LayoutGrid },
  { to: '/projects', label: 'Projects', hint: 'All client projects', icon: FolderClosed },
  { to: '/tasks', label: 'Tasks', hint: 'List and board', icon: CircleCheck },
  { to: '/updates', label: 'Updates', hint: 'Published and drafts', icon: FileText },
  { to: '/github', label: 'GitHub Activity', hint: 'Commits, PRs, issues', icon: GithubIcon },
  { to: '/automations', label: 'Automations', hint: 'If-this-then-that rules', icon: Workflow },
  { to: '/sharing', label: 'Shared Access', hint: 'Client links', icon: Share2 },
]

export function CommandPalette({ open, onClose, navigate }) {
  const { projects, tasks } = useApp()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setSelected(0)
      const timer = setTimeout(() => inputRef.current?.focus(), 60)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    const pageResults = PAGES.filter((page) => !term || page.label.toLowerCase().includes(term))
    const projectResults = projects
      .filter((project) => !term || `${project.name} ${project.client}`.toLowerCase().includes(term))
      .slice(0, 5)
      .map((project) => ({
        id: `project-${project.id}`,
        group: 'Projects',
        label: project.name,
        hint: project.client,
        to: `/projects/${project.id}`,
        icon: FolderClosed,
      }))
    const taskResults = tasks
      .filter((task) => term && task.title.toLowerCase().includes(term))
      .slice(0, 5)
      .map((task) => ({
        id: `task-${task.id}`,
        group: 'Tasks',
        label: task.title,
        hint: `${task.status} · ${projects.find((p) => p.id === task.projectId)?.client ?? 'Project'}`,
        to: `/tasks?search=${encodeURIComponent(task.title)}`,
        icon: CircleCheck,
      }))
    return [
      ...pageResults.map((page) => ({ ...page, id: `page-${page.to}`, group: 'Navigate' })),
      ...projectResults,
      ...taskResults,
    ]
  }, [query, projects, tasks])

  useEffect(() => {
    setSelected(0)
  }, [query])

  if (!open) return null

  const choose = (item) => {
    if (!item) return
    navigate(item.to)
    onClose()
  }

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setSelected((index) => (index + 1) % Math.max(results.length, 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setSelected((index) => (index - 1 + results.length) % Math.max(results.length, 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(results[selected])
    }
  }

  let lastGroup = null

  return createPortal(
    <AnimatePresence>
      <motion.div
        className="palette-layer"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
      >
        <div className="palette-scrim" onClick={onClose} aria-hidden="true" />
        <motion.div
          className="palette"
          role="dialog"
          aria-modal="true"
          aria-label="Search workspace"
          initial={{ opacity: 0, y: -14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        >
          <div className="palette__search">
            <Search size={18} aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Search projects, tasks, pages…"
              aria-label="Search projects, tasks and pages"
              autoComplete="off"
            />
            <kbd>esc</kbd>
          </div>
          <div className="palette__results" role="listbox" aria-label="Search results">
            {results.length === 0 ? (
              <div className="palette__empty">
                <Sparkles size={18} aria-hidden="true" />
                <p>No results for “{query}”.</p>
                <span>Try a project name, a page, or a task title.</span>
              </div>
            ) : (
              results.map((item, index) => {
                const showGroup = item.group !== lastGroup
                lastGroup = item.group
                return (
                  <div key={item.id}>
                    {showGroup ? <p className="palette__group">{item.group}</p> : null}
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected === index}
                      className={`palette__item ${selected === index ? 'is-selected' : ''}`}
                      onMouseEnter={() => setSelected(index)}
                      onClick={() => choose(item)}
                    >
                      <span className="palette__icon"><item.icon size={16} aria-hidden="true" /></span>
                      <span className="palette__label">
                        <span className="palette__title">{item.label}</span>
                        <span className="palette__hint">{item.hint}</span>
                      </span>
                      {item.to.startsWith('/projects') ? <Badge tone="gray">Project</Badge> : null}
                      <ArrowRight size={14} className="palette__arrow" aria-hidden="true" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
          <div className="palette__foot">
            <span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span>
            <span><kbd>↵</kbd> to open</span>
            <span className="palette__demo">Frontend demo · no search service connected</span>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  )
}
