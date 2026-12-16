import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AppProvider, useApp } from './state/store'
import { useRouter } from './lib/router'
import { Sidebar, MobileDrawer, MobileNav } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { CommandPalette } from './components/CommandPalette'
import { ToastStack, EmptyState, Modal } from './components/ui'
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
import { Check, Compass, Lock, Sparkles, X } from 'lucide-react'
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

const UPGRADE_NUDGE_KEY = 'tusk-upgrade-nudge-v1'

const PLAN_COMPARISON = [
  { label: 'Projects', free: '1 project', paid: 'Unlimited projects' },
  { label: 'Tasks, board & milestones', free: true, paid: true },
  { label: 'Groq AI assistant & task drafting', free: '5 / day', paid: '30 / day' },
  { label: 'Live Client Share link & chat', free: false, paid: true },
  { label: 'GitHub OAuth (private repos)', free: false, paid: true },
  { label: 'Client updates & history', free: false, paid: true },
]

function PlanComparison({ onPay, busy }) {
  return (
    <div className="plan-compare">
      <div className="plan-col">
        <div className="plan-col__head">
          <p className="plan-col__name">Free</p>
          <span className="plan-col__badge">Current</span>
        </div>
        <p className="plan-col__price">₱0 <span>forever</span></p>
        <ul className="plan-col__list">
          {PLAN_COMPARISON.map((row) => (
            <li key={row.label} className={row.free === false ? 'is-off' : ''}>
              {row.free === false ? <X size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
              <span>
                {row.label}
                {typeof row.free === 'string' ? ` (${row.free})` : ''}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="plan-col plan-col--pro">
        <div className="plan-col__head">
          <p className="plan-col__name">
            <Sparkles size={14} aria-hidden="true" /> Tusk Complete
          </p>
          <span className="plan-col__badge plan-col__badge--pro">One-time</span>
        </div>
        <p className="plan-col__price">₱{PLAN_PRICE} <span>pay once, yours forever</span></p>
        <ul className="plan-col__list">
          {PLAN_COMPARISON.map((row) => (
            <li key={row.label}>
              <Check size={14} aria-hidden="true" />
              <span>
                {row.label}
                {typeof row.paid === 'string' ? ` (${row.paid})` : ''}
              </span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--primary plan-col__cta" onClick={onPay} disabled={busy}>
          {busy ? 'Opening checkout…' : `Unlock Tusk Complete · ₱${PLAN_PRICE}`}
        </button>
      </div>
    </div>
  )
}

function Paywall({ title, message }) {
  const { purchasePlan, hasPaidPlan, profile } = useApp()
  const { navigate } = useRouter()
  const [busy, setBusy] = useState(false)

  const pay = async () => {
    if (busy) return
    setBusy(true)
    const result = await purchasePlan({ method: 'Xendit' })
    if (result?.redirecting) return
    setBusy(false)
    if (!result?.error) navigate('/overview')
  }

  if (hasPaidPlan) return null

  const name = (profile?.name || 'there').split(' ')[0]

  return (
    <div className="page">
      <div className="card" style={{ maxWidth: 780, margin: '20px auto', display: 'flex', flexDirection: 'column', gap: 16, padding: 28 }}>
        <p className="eyebrow">Welcome to Tusk</p>
        <h1 className="page-title" style={{ fontSize: 30, lineHeight: 1.15 }}>{title || `Hi ${name}, unlock your full workspace`}</h1>
        <p className="page-head__desc" style={{ fontSize: 14.5 }}>
          {message || 'Start free with 1 project, or pay ₱99 once via Xendit (GCash, Maya, Card, GrabPay) to unlock everything forever.'}
        </p>
        <PlanComparison onPay={pay} busy={busy} />
        <div className="admin-banner" role="note" style={{ borderColor: 'rgba(59,130,246,0.18)', background: 'rgba(59,130,246,0.06)' }}>
          <Lock size={16} aria-hidden="true" />
          <p><strong>Secure checkout via Xendit.</strong> Supports GCash, Maya, Card, GrabPay, and bank transfer. No recurring charges.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/projects')}>
            Start with 1 free project
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/settings')}>
            Go to Settings
          </button>
          <span className="muted" style={{ fontSize: 12.5, marginLeft: 'auto' }}>Signed in as {profile?.email || 'user'}.</span>
        </div>
      </div>
    </div>
  )
}

function Workspace() {
  const { path, segments, query, navigate } = useRouter()
  const { preferences, setPreferences, toasts, dismissToast, isAuthenticated, authLoading, profile, hasPaidPlan, purchasePlan } = useApp()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [splash, setSplash] = useState(false)
  const [tour, setTour] = useState(false)
  const [upgradeModal, setUpgradeModal] = useState(false)
  const [upgradeBusy, setUpgradeBusy] = useState(false)
  const wasAuthenticated = useRef(false)
  const splashShown = useRef(false)
  const tourCheckedFor = useRef('')
  const nudgeCheckedFor = useRef('')
  const isMobile = useMediaQuery('(max-width: 900px)')
  const collapsed = preferences.compactSidebar

  // Splash: once on first load (not on client share views), never twice after authLoading.
  useEffect(() => {
    const isClient = segments[0] === 'client'
    if (authLoading) {
      splashShown.current = true
      wasAuthenticated.current = true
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

  // New free user welcome upgrade popup (shown once per account after splash + tour)
  useEffect(() => {
    if (splash || tour || !isAuthenticated || hasPaidPlan || !profile?.email || segments[0] === 'client' || segments[0] === 'upgrade') {
      return undefined
    }
    const key = `${UPGRADE_NUDGE_KEY}:${profile.email.toLowerCase()}`
    if (nudgeCheckedFor.current === key) return undefined
    let seen = false
    try { seen = localStorage.getItem(key) === '1' } catch { seen = false }
    if (seen) {
      nudgeCheckedFor.current = key
      return undefined
    }
    const t = setTimeout(() => {
      nudgeCheckedFor.current = key
      setUpgradeModal(true)
    }, 500)
    return () => clearTimeout(t)
  }, [splash, tour, isAuthenticated, hasPaidPlan, profile?.email, segments])

  const dismissUpgradeModal = () => {
    setUpgradeModal(false)
    if (profile?.email) {
      try { localStorage.setItem(`${UPGRADE_NUDGE_KEY}:${profile.email.toLowerCase()}`, '1') } catch { /* ignore */ }
    }
  }

  const startUpgradeFromModal = async () => {
    if (upgradeBusy) return
    setUpgradeBusy(true)
    const result = await purchasePlan({ method: 'Xendit' })
    if (result?.redirecting) return
    setUpgradeBusy(false)
    if (!result?.error) dismissUpgradeModal()
  }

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
      <Modal
        open={upgradeModal && !hasPaidPlan}
        onClose={dismissUpgradeModal}
        size="lg"
        title={`Welcome to Tusk, ${(profile?.name || 'there').split(' ')[0]}!`}
        description="Compare your Free workspace with Tusk Complete — one-time ₱99, no monthly subscription."
        footer={
          <>
            <span className="modal__footer-spacer" />
            <button type="button" className="btn btn--secondary" onClick={dismissUpgradeModal}>
              Continue with Free
            </button>
          </>
        }
      >
        <PlanComparison onPay={startUpgradeFromModal} busy={upgradeBusy} />
      </Modal>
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
