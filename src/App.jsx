import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AppProvider, useApp } from './state/store'
import { useRouter } from './lib/router'
import { Sidebar, MobileDrawer, MobileNav } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { CommandPalette } from './components/CommandPalette'
import { ToastStack, EmptyState } from './components/ui'
import { AuthScreen } from './components/AuthScreen'
import { SplashScreen } from './components/SplashScreen'
import { MascotTour, TOUR_KEY } from './components/MascotTour'
import { Overview } from './pages/Overview'
import { Projects } from './pages/Projects'
import { ProjectDetail } from './pages/ProjectDetail'
import { Tasks } from './pages/Tasks'
import { TaskDetail } from './pages/TaskDetail'
import { Landing } from './pages/Landing'
import { Updates, UpdateEditor } from './pages/Updates'
import { GithubActivity } from './pages/GithubActivity'
import { Assistant } from './pages/Assistant'
import { Sharing } from './pages/Sharing'
import { Settings } from './pages/Settings'
import { Admin } from './pages/Admin'
import { ClientView } from './pages/ClientView'
import { Compass, Lock } from 'lucide-react'
import { GithubIcon } from './components/GithubIcon.jsx'
import { PLAN_PRICE } from './state/store'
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

function Paywall({ title, message }) {
  const { purchasePlan, hasPaidPlan, profile } = useApp()
  const { navigate } = useRouter()
  const [busy, setBusy] = useState(false)

  const pay = () => {
    setBusy(true)
    const result = purchasePlan({ method: 'PayMongo (mock)' })
    setBusy(false)
    if (!result?.error) navigate('/overview')
  }

  if (hasPaidPlan) return null

  const name = (profile?.name || 'there').split(' ')[0]

  return (
    <div className="page">
      <div className="card" style={{ maxWidth: 680, margin: '24px auto', display: 'flex', flexDirection: 'column', gap: 16, padding: 28 }}>
        <p className="eyebrow">Welcome to Tusk</p>
        <h1 className="page-title" style={{ fontSize: 32, lineHeight: 1.15 }}>{title || `Hi ${name}, you are almost ready!`}</h1>
        <p className="page-head__desc" style={{ fontSize: 14.5 }}>
          {message || 'We are happy to have you here. You can create 1 project for free and set up your account. When you are ready, pay once to unlock sharing and all other features.'}
        </p>
        <div className="admin-banner" role="note" style={{ borderColor: 'rgba(59,130,246,0.18)', background: 'rgba(59,130,246,0.06)' }}>
          <Lock size={17} aria-hidden="true" />
          <p><strong>Mock payment.</strong> This is only a test. No real money is charged.</p>
        </div>
        <div className="card" style={{ background: 'var(--surface-2)' }}>
          <p className="card__title">Tusk Complete</p>
          <p className="stat__value" style={{ marginTop: 6 }}>₱{PLAN_PRICE}</p>
          <p className="card__desc">One-time payment. Full access after payment.</p>
          <ul style={{ margin: '10px 0 0', paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.8 }}>
            <li>Create unlimited projects</li>
            <li>Share projects with your client</li>
            <li>Use tasks, updates, GitHub activity, and AI assistant</li>
          </ul>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--primary" onClick={pay} disabled={busy}>
            {busy ? 'Processing...' : 'Pay now (mock)'}
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/projects')}>
            Start with 1 free project
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/settings')}>
            Go to Settings
          </button>
        </div>
        <p className="muted" style={{ fontSize: 12.5 }}>Signed in as {profile?.email || 'user'}.</p>
      </div>
    </div>
  )
}

function Workspace() {
  const { path, segments, query, navigate } = useRouter()
  const { preferences, setPreferences, toasts, dismissToast, isAuthenticated, authLoading, profile, hasPaidPlan } = useApp()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [splash, setSplash] = useState(false)
  const [tour, setTour] = useState(false)
  const wasAuthenticated = useRef(false)
  const splashShown = useRef(false)
  const tourCheckedFor = useRef('')
  const isMobile = useMediaQuery('(max-width: 900px)')
  const collapsed = preferences.compactSidebar

  // Splash: once on first load (not on client share views), and again right after sign-in.
  useEffect(() => {
    const isClient = segments[0] === 'client'
    if (authLoading) {
      splashShown.current = true
      return
    }
    if (!splashShown.current && !isClient) {
      splashShown.current = true
      setSplash(true)
    }
    if (isAuthenticated && !wasAuthenticated.current) {
      wasAuthenticated.current = true
      if (!isClient) setSplash(true)
    } else if (!isAuthenticated) {
      wasAuthenticated.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, authLoading, segments[0]])

  // Splash auto-hide (and tour starts right after it).
  useEffect(() => {
    if (!splash) return undefined
    const t = setTimeout(() => setSplash(false), 1250)
    return () => clearTimeout(t)
  }, [splash])

  // Mascot tour: first user only (per account), after splash.
  useEffect(() => {
    if (splash) return undefined
    if (!isAuthenticated || !profile?.email) return undefined
    const key = `${TOUR_KEY}:${profile.email.toLowerCase()}`
    if (tourCheckedFor.current === key) return undefined
    let done = false
    try { done = localStorage.getItem(key) === '1' } catch { done = false }
    if (done) {
      tourCheckedFor.current = key
      return undefined
    }
    const t = setTimeout(() => {
      tourCheckedFor.current = key
      setTour(true)
    }, 350)
    return () => clearTimeout(t)
  }, [splash, isAuthenticated, profile?.email])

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

  const [root, second, third, fourth] = segments
  const isClientView = root === 'client'
  const isLanding = root === 'welcome'
  const isAuthRoute = root === 'auth' || root === 'login'
  const isAdminRoute = root === 'admin'

  if (isAdminRoute) {
    return (
      <>
        <Admin />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (isLanding) {
    return (
      <>
        <Landing />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (authLoading && !isClientView) {
    return (
      <>
        <SplashScreen onDone={() => {}} />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    )
  }

  if (!isAuthenticated && !isClientView) {
    if (!isAuthRoute) {
      return (
        <>
          <Landing />
          <ToastStack toasts={toasts} onDismiss={dismissToast} />
        </>
      )
    }
    return (
      <>
        <AuthScreen />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
        <AnimatePresence>{splash ? <SplashScreen onDone={() => setSplash(false)} /> : null}</AnimatePresence>
      </>
    )
  }

  let page = null
  const needsPayment = isAuthenticated && !hasPaidPlan && !isClientView
  const projectTab = root === 'projects' ? (third || 'overview') : null
  const blockedProjectTab = projectTab && ['sharing', 'github', 'assistant', 'tasks', 'updates', 'chat'].includes(projectTab)
  const allowedWhenUnpaid =
    !root ||
    root === 'overview' ||
    root === 'settings' ||
    root === 'upgrade' ||
    root === 'projects' // project page allowed, but some tabs/actions are blocked below

  if (needsPayment && (!allowedWhenUnpaid || blockedProjectTab || root === 'tasks' || root === 'updates' || root === 'assistant' || root === 'github' || root === 'sharing')) {
    const msg =
      root === 'sharing' || projectTab === 'sharing'
        ? 'Sharing with a client is available after payment. You can still create 1 project for free.'
        : 'This feature is available after payment. You can still create 1 project for free and use Settings.'
    page = <Paywall title="Unlock the full workspace" message={msg} />
  } else if (isClientView) {
    page = <ClientView projectId={second ?? ''} />
  } else if (root === 'upgrade') {
    page = <Paywall />
  } else if (!root || root === 'overview' || root === 'auth' || root === 'login') {
    page = <Overview />
  } else if (root === 'projects') {
    if (second && third === 'tasks' && fourth) {
      page = <TaskDetail projectId={second} taskId={fourth} />
    } else {
      page = second ? <ProjectDetail projectId={second} tab={third} /> : <Projects />
    }
  } else if (root === 'tasks') {
    page = second ? <TaskDetail taskId={second} /> : <Tasks />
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
        <AnimatePresence>{splash ? <SplashScreen onDone={() => setSplash(false)} /> : null}</AnimatePresence>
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
          back={
            root === 'projects' && second && third === 'tasks' && fourth
              ? { label: 'Project tasks', to: `/projects/${second}/tasks` }
              : root === 'projects' && second
                ? { label: 'All projects', to: '/projects' }
                : root === 'tasks' && second
                  ? { label: 'All tasks', to: '/tasks' }
                  : root === 'updates' && second
                    ? { label: 'Updates', to: '/updates' }
                    : null
          }
        />
        <main id="main-content" className="shell__content" tabIndex={-1}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={
                root === 'projects' && second && !(third === 'tasks' && fourth)
                  ? `/projects/${second}`
                  : path + (query.status ?? '')
              }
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
      <AnimatePresence>{tour ? <MascotTour email={profile?.email || ''} onFinish={() => setTour(false)} /> : null}</AnimatePresence>
      <AnimatePresence>{splash ? <SplashScreen onDone={() => setSplash(false)} /> : null}</AnimatePresence>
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
