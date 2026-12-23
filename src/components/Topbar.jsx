import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Bell,
  ChevronDown,
  Cloud,
  ExternalLink,
  Menu,
  Search,
  Settings,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { useApp } from '../state/store'
import { Avatar, Badge, IconButton } from './ui'
import { AnalysisTrigger } from './Analysis'
import { initialsForName } from '../lib/derive'

function useOutsideClose(open, onClose) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onClose()
    }
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  return ref
}

export function Topbar({ navigate, onOpenSearch, onOpenMenu, isMobile, back = null }) {
  const { notifications, markAllNotificationsRead, markNotificationRead, profile, logout, projects, aiUsage } = useApp()
  const [bellOpen, setBellOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const bellRef = useOutsideClose(bellOpen, () => setBellOpen(false))
  const profileRef = useOutsideClose(profileOpen, () => setProfileOpen(false))

  const unread = notifications.filter((item) => !item.read).length
  const firstName = (profile?.name || 'Account').trim().split(/\s+/)[0]

  return (
    <header className="topbar">
      <div className="topbar__left">
        {isMobile ? <IconButton label="Open navigation" icon={Menu} onClick={onOpenMenu} /> : null}
        {back ? (
          <button type="button" className="topbar__back" onClick={() => navigate(back.to)}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span>{back.label}</span>
          </button>
        ) : null}
        <button type="button" className="search-trigger" onClick={onOpenSearch} aria-label="Search workspace">
          <Search size={15} aria-hidden="true" />
          <span className="search-trigger__text">Search projects, tasks, updates…</span>
          <kbd className="search-trigger__kbd">⌘K</kbd>
        </button>
      </div>

      <div className="topbar__right">
        <AnalysisTrigger navigate={navigate} />
        {aiUsage ? (
          <button
            type="button"
            className={`topbar-ai ${
              aiUsage.unlimited
                ? 'is-unlimited'
                : aiUsage.remaining === 0
                  ? 'is-empty'
                  : aiUsage.remaining <= 1
                    ? 'is-low'
                    : ''
            }`}
            onClick={() => navigate('/settings?tab=ai')}
            title={
              aiUsage.unlimited
                ? aiUsage.byok
                  ? 'Using your own Groq API key (unlimited)'
                  : 'Unlimited Groq AI access'
                : `${aiUsage.remaining} of ${aiUsage.limit} free daily Groq AI requests left · Click to add your own key`
            }
          >
            <Sparkles size={13} aria-hidden="true" />
            <span className="tabular">
              {aiUsage.unlimited ? (aiUsage.byok ? 'BYOK · ∞' : 'AI · ∞') : `${aiUsage.remaining}/${aiUsage.limit} AI`}
            </span>
          </button>
        ) : null}
        <div className="popover-anchor" ref={bellRef}>
          <button
            type="button"
            className={`icon-btn ${bellOpen ? 'is-active' : ''}`}
            aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
            aria-expanded={bellOpen}
            onClick={() => setBellOpen((open) => !open)}
          >
            <Bell size={18} strokeWidth={1.9} />
            {unread ? <span className="icon-btn__dot" aria-hidden="true" /> : null}
          </button>
          <AnimatePresence>
            {bellOpen ? (
              <motion.div
                className="popover popover--notifications"
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.99 }}
                transition={{ duration: 0.16 }}
              >
                <div className="popover__head">
                  <span>Notifications</span>
                  {unread ? (
                    <button type="button" className="link-btn" onClick={markAllNotificationsRead}>
                      Mark all read
                    </button>
                  ) : null}
                </div>
                <ul className="notif-list">
                  {notifications.length===0 ? (<li><p className="muted" style={{padding:'12px'}}>No notifications yet.</p></li>) : notifications.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`notif ${item.read ? '' : 'is-unread'}`}
                        onClick={() => {
                          markNotificationRead(item.id)
                          navigate(item.href)
                          setBellOpen(false)
                        }}
                      >
                        <span className={`notif__dot notif__dot--${item.tone}`} aria-hidden="true" />
                        <span className="notif__body">
                          <span className="notif__title">{item.title}</span>
                          <span className="notif__text">{item.body}</span>
                          <span className="notif__time">{item.time}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="popover__foot">
                  <span className="muted">Live updates via Socket.IO</span>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <div className="popover-anchor" ref={profileRef}>
          <button
            type="button"
            className="profile-trigger"
            onClick={() => setProfileOpen((open) => !open)}
            aria-expanded={profileOpen}
            aria-label="Account menu"
          >
            <Avatar person={{ initials: initialsForName(profile?.name), tone: 'blue', name: profile.name }} size={30} />
            <span className="profile-trigger__name">{firstName}</span>
            <ChevronDown size={14} aria-hidden="true" className="profile-trigger__chev" />
          </button>
          <AnimatePresence>
            {profileOpen ? (
              <motion.div
                className="popover popover--profile"
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.99 }}
                transition={{ duration: 0.16 }}
              >
                <div className="profile-card">
                  <Avatar person={{ initials: initialsForName(profile?.name), tone: 'blue', name: profile.name }} size={38} />
                  <span>
                    <span className="profile-card__name">{profile.name}</span>
                    <span className="profile-card__email">{profile.email}</span>
                  </span>
                </div>
                <div className="popover__separator" />
                <button type="button" className="menu-item" onClick={() => { navigate('/settings'); setProfileOpen(false) }}>
                  <UserRound size={15} aria-hidden="true" /> Profile
                </button>
                <button type="button" className="menu-item" onClick={() => { navigate('/settings'); setProfileOpen(false) }}>
                  <Settings size={15} aria-hidden="true" /> Settings
                </button>
                <button
                  type="button"
                  className="menu-item"
                  onClick={() => { navigate(projects[0] ? '/client/'+projects[0].id : '/projects'); setProfileOpen(false) }}
                >
                  <ExternalLink size={15} aria-hidden="true" /> Preview client view
                </button>
                <button type="button" className="menu-item" onClick={() => { logout(); setProfileOpen(false) }}>Sign out</button>
                <div className="popover__separator" />
                <div className="popover__foot popover__foot--split">
                  <span className="muted">Tusk workspace</span>
                  <Badge tone="green"><Cloud size={11} aria-hidden="true" /> Synced</Badge>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </header>
  )
}
