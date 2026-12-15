import { motion } from 'framer-motion'
import {
  ChevronsLeft,
  ChevronsRight,
  CircleCheck,
  FileText,
  FolderClosed,
  LayoutGrid,
  Settings,
  Share2,
  X,
} from 'lucide-react'
import { GithubIcon } from './GithubIcon.jsx'
import { useApp } from '../state/store'

export function Brand({ compact = false }) {
  return (
    <span className={`brand ${compact ? 'brand--compact' : ''}`}>
      <span className="brand__mark" aria-hidden="true">
        <img src="/logo-256.webp" alt="" className="brand__logo" width="34" height="34" />
      </span>
      <motion.span
        className="brand__word"
        initial={false}
        animate={{ opacity: compact ? 0 : 1, width: compact ? 0 : 'auto' }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        style={{ overflow: 'hidden', whiteSpace: 'nowrap' }}
      >
        Tusk<span className="brand__dot" aria-hidden="true" />
      </motion.span>
    </span>
  )
}

function FadeLabel({ show, children, className = '' }) {
  return (
    <motion.span
      className={className}
      initial={false}
      animate={{ opacity: show ? 1 : 0, x: show ? 0 : -4 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden={!show}
    >
      {children}
    </motion.span>
  )
}

const NAV = [
  {
    label: 'Workspace',
    items: [
      { to: '/overview', label: 'Overview', icon: LayoutGrid },
      { to: '/projects', label: 'Projects', icon: FolderClosed },
      { to: '/tasks', label: 'Tasks', icon: CircleCheck },
      { to: '/updates', label: 'Updates', icon: FileText },
    ],
  },
  {
    label: 'Development',
    items: [
      { to: '/github', label: 'GitHub Activity', icon: GithubIcon },
      { to: '/sharing', label: 'Shared Access', icon: Share2 },
    ],
  },
]

function isActive(path, to) {
  if (to === '/overview') return path === '/' || path === '/overview'
  if (to === '/projects') return path.startsWith('/projects')
  return path === to || path.startsWith(`${to}/`)
}

function NavList({ path, navigate, collapsed, onNavigate, openTaskCount }) {
  return NAV.map((group) => (
    <div className="sidebar__group" key={group.label}>
      {collapsed ? (
        <div className="sidebar__rule" aria-hidden="true" />
      ) : (
        <p className="sidebar__group-label">{group.label}</p>
      )}
      <ul className="sidebar__nav">
        {group.items.map((item) => {
          const active = isActive(path, item.to)
          return (
            <li key={item.to}>
              <button
                type="button"
                className={`nav-item ${active ? 'is-active' : ''}`}
                data-tour={item.to === '/projects' ? 'sidebar-projects' : item.to === '/tasks' ? 'sidebar-tasks' : undefined}
                onClick={() => {
                  navigate(item.to)
                  onNavigate?.()
                }}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-active"
                    className="nav-item__bg"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  />
                ) : null}
                <item.icon size={17} strokeWidth={2} aria-hidden="true" className="nav-item__icon" />
                <FadeLabel show={!collapsed} className="nav-item__label">{item.label}</FadeLabel>
                {!collapsed && item.to === '/tasks' && openTaskCount > 0 ? <span className="nav-item__count">{openTaskCount}</span> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  ))
}

export function Sidebar({ collapsed, onToggle, path, navigate }) {
  const { tasks, profile } = useApp()
  const openTaskCount = tasks.filter((task) => task.status !== 'Completed').length
  const workspaceInitials = profile?.name
    ? profile.name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
    : 'TS'
  return (
    <aside className={`sidebar ${collapsed ? 'is-collapsed' : ''}`} aria-label="Primary">
      <div className="sidebar__top">
        <button type="button" className="sidebar__brand-btn" onClick={() => navigate('/overview')} aria-label="Tusk home">
          <Brand compact={collapsed} />
        </button>
        <button
          type="button"
          className="sidebar__collapse"
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        </button>
      </div>

      <nav className="sidebar__scroll">
        <NavList path={path} navigate={navigate} collapsed={collapsed} openTaskCount={openTaskCount} />
      </nav>

      <div className="sidebar__footer">
        <button
          type="button"
          className={`nav-item ${path === '/settings' ? 'is-active' : ''}`}
          onClick={() => navigate('/settings')}
          title={collapsed ? 'Settings' : undefined}
        >
          {path === '/settings' ? (
            <motion.span layoutId="nav-active" className="nav-item__bg" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
          ) : null}
          <Settings size={17} strokeWidth={2} aria-hidden="true" className="nav-item__icon" />
          <FadeLabel show={!collapsed} className="nav-item__label">Settings</FadeLabel>
        </button>
        <motion.div
          className="sidebar__workspace"
          initial={false}
          animate={{ opacity: collapsed ? 0 : 1, height: collapsed ? 0 : 'auto', marginTop: collapsed ? 0 : 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          style={{ overflow: 'hidden' }}
          aria-hidden={collapsed}
        >
          <span className="sidebar__workspace-avatar">{workspaceInitials}</span>
          <span className="sidebar__workspace-text">
            <span className="sidebar__workspace-name">{profile?.name ?? 'Your workspace'}</span>
            <span className="sidebar__workspace-meta">Solo workspace</span>
          </span>
          <span className="sidebar__plan">Free</span>
        </motion.div>
      </div>
    </aside>
  )
}

export function MobileNav({ path, navigate }) {
  const items = [
    { to: '/overview', label: 'Home', icon: LayoutGrid },
    { to: '/projects', label: 'Projects', icon: FolderClosed },
    { to: '/tasks', label: 'Tasks', icon: CircleCheck },
    { to: '/updates', label: 'Updates', icon: FileText },
    { to: '/github', label: 'GitHub', icon: GithubIcon },
  ]
  return (
    <nav className="mobile-nav" aria-label="Primary mobile">
      {items.map((item) => {
        const active = isActive(path, item.to)
        return (
          <button
            key={item.to}
            type="button"
            className={`mobile-nav__item ${active ? 'is-active' : ''}`}
            onClick={() => navigate(item.to)}
            aria-current={active ? 'page' : undefined}
          >
            <item.icon size={21} strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export function MobileDrawer({ open, onClose, path, navigate }) {
  const { tasks } = useApp()
  const openTaskCount = tasks.filter((task) => task.status !== 'Completed').length
  return (
    <div className={`drawer-layer ${open ? 'is-open' : ''}`} aria-hidden={!open}>
      <div className="drawer-scrim" onClick={onClose} aria-hidden="true" />
      <motion.aside
        className="drawer"
        initial={false}
        animate={{ x: open ? 0 : '-104%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        aria-label="Navigation drawer"
      >
        <div className="drawer__header">
          <Brand />
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>
        <nav className="drawer__nav">
          <NavList path={path} navigate={navigate} collapsed={false} onNavigate={onClose} openTaskCount={openTaskCount} />
          <div className="sidebar__group">
            <p className="sidebar__group-label">Account</p>
            <button
              type="button"
              className={`nav-item ${path === '/settings' ? 'is-active' : ''}`}
              onClick={() => {
                navigate('/settings')
                onClose()
              }}
            >
              <Settings size={17} aria-hidden="true" className="nav-item__icon" />
              <span className="nav-item__label">Settings</span>
            </button>
          </div>
        </nav>
      </motion.aside>
    </div>
  )
}
