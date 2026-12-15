import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AppProvider, useApp } from './state/store'
import { useRouter } from './lib/router'
import { Sidebar, MobileDrawer, MobileNav } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { CommandPalette } from './components/CommandPalette'
import { ToastStack, EmptyState } from './components/ui'
import { AuthScreen } from './components/AuthScreen'
import { Overview } from './pages/Overview'
import { Projects } from './pages/Projects'
import { ProjectDetail } from './pages/ProjectDetail'
import { Tasks } from './pages/Tasks'
import { Updates, UpdateEditor } from './pages/Updates'
import { GithubActivity } from './pages/GithubActivity'
import { Assistant } from './pages/Assistant'
import { Sharing } from './pages/Sharing'
import { Settings } from './pages/Settings'
import { ClientView } from './pages/ClientView'
import { Compass } from 'lucide-react'
import { GithubIcon } from './components/GithubIcon.jsx'
import './styles/layout.css'
import './styles/ui.css'
import './styles/pages.css'

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window === 'undefined' ? false : window.matchMedia(query).matches,
  )
  useEffect(() => {
    const mql = window.matchMedia(query)
    const listener = (event) => setMatches(event.matches)
    setMatches(mql.matches)
    mql.addEventListener('change', listener)
    return () => mql.removeEventListener('change', listener)
  }, [query])
  return matches
}

function Workspace() {
  const { path, segments, query, navigate } = useRouter()
  const { preferences, setPreferences, toasts, dismissToast, isAuthenticated } = useApp()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const isMobile = useMediaQuery('(max-width: 900px)')
  const collapsed = preferences.compactSidebar

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    setDrawerOpen(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [path])

  const [root, second, third] = segments
  const isClientView = root === 'client'

  if (!isAuthenticated && !isClientView) {
    return (
      <>
        <AuthScreen />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  let page = null
  if (isClientView) {
    page = <ClientView projectId={second ?? ''} />
  } else if (!root || root === 'overview') {
    page = <Overview />
  } else if (root === 'projects') {
    page = second ? <ProjectDetail projectId={second} tab={third} /> : <Projects />
  } else if (root === 'tasks') {
    page = <Tasks />
  } else if (root === 'updates') {
    if (!second) page = <Updates />
    else if (second === 'new') page = <UpdateEditor />
    else page = <UpdateEditor updateId={second} />
  } else if (root === 'github') {
    page = <GithubActivity />
  } else if (root === 'assistant') {
    page = <Assistant />
  } else if (root === 'sharing') {
    page = <Sharing />
  } else if (root === 'settings') {
    page = <Settings />
  } else {
    page = (
      <div className="page">
        <EmptyState
          icon={Compass}
          title="Page not found"
          description={`There is no route for ${path}.`}
          action={<button type="button" className="btn btn--secondary" onClick={() => navigate('/overview')}>Back to overview</button>}
        />
      </div>
    )
  }

  if (isClientView) {
    return (
      <>
        {page}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (!isAuthenticated) {
    return (
      <>
        <AuthScreen />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  return (
    <div className={`shell ${collapsed ? 'shell--collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setPreferences({ ...preferences, compactSidebar: !collapsed })}
        path={path}
        navigate={navigate}
      />

      <div className="shell__main">
        <Topbar
          navigate={navigate}
          onOpenSearch={() => setPaletteOpen(true)}
          onOpenMenu={() => setDrawerOpen(true)}
          isMobile={isMobile}
        />
        <main id="main-content" className="shell__content" tabIndex={-1}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={path + (query.status ?? '')}
              className="page-transition"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {page}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <MobileNav path={path} navigate={navigate} />
      <MobileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        path={path}
        navigate={navigate}
      />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} navigate={navigate} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  )
}
