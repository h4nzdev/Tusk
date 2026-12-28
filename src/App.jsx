import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AppProvider, useApp } from './state/store'
import { useRouter } from './lib/router'
import { Sidebar, MobileDrawer, MobileNav } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { CommandPalette } from './components/CommandPalette'
import { ToastStack, EmptyState, Modal, PinPad } from './components/ui'
import { GlobalLoading } from './components/GlobalLoading'
import { AuthScreen } from './components/AuthScreen'
import { SplashScreen } from './components/SplashScreen'
import { MascotTour, TOUR_KEY } from './components/MascotTour'
import { ThankYouOverlay } from './components/ThankYouOverlay'
import { Overview } from './pages/Overview'
import { Projects } from './pages/Projects'
import { NewProject } from './pages/NewProject'
import { ProjectDetail } from './pages/ProjectDetail'
import { Tasks } from './pages/Tasks'
import { Roadmap } from './pages/Roadmap'
import { TaskDetail } from './pages/TaskDetail'
import { Landing } from './pages/Landing'
import { Updates, UpdateEditor } from './pages/Updates'
import { GithubActivity } from './pages/GithubActivity'
import { Automations } from './pages/Automations'
import { Assistant } from './pages/Assistant'
import { Sharing } from './pages/Sharing'
import { Settings } from './pages/Settings'
import { ToolsPage } from './pages/ToolsPage'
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
  { label: 'Groq AI (chat, codebase analysis, task drafting & commit checks)', free: '5 / day', paid: '5 / day + unlimited BYOK' },
  { label: 'Tasks, project-grouped whiteboard & milestones', free: false, paid: true },
  { label: 'Interactive Project Mind Map (Roadmap)', free: false, paid: true },
  { label: 'Real-time Socket.IO sync, auto status chat & in-app alerts', free: false, paid: true },
  { label: 'Team collaboration (invite devs by @username or email)', free: false, paid: true },
  { label: 'Client Portal (passcode lock, view-only toggle, client AI & theme)', free: false, paid: true },
  { label: 'Automatic dev & client email notifications', free: false, paid: true },
  { label: 'GitHub OAuth (private & collab repos, live commits & PRs)', free: false, paid: true },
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
          <p><strong>One-time ₱99 via Xendit</strong> (GCash, Maya, Card, GrabPay). Includes 5 built-in AI requests/day — add your own free Groq API key in Settings anytime for unlimited AI &amp; read-only GitHub code analysis.</p>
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
  const { preferences, setPreferences, toasts, dismissToast, isAuthenticated, authLoading, session, profile, hasPaidPlan, purchasePlan, saveUsername, pinUnlocked, savePasscode, verifyPasscode, logout } = useApp()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [splash, setSplash] = useState(false)
  const [tour, setTour] = useState(false)
  const [thankYouOpen, setThankYouOpen] = useState(false)
  const [upgradeModal, setUpgradeModal] = useState(false)
  const [upgradeBusy, setUpgradeBusy] = useState(false)
  const [usernameModal, setUsernameModal] = useState(false)
  const [usernameInput, setUsernameInput] = useState('')
  const [passcodeSetupModal, setPasscodeSetupModal] = useState(false)
  const [setupPinInput, setSetupPinInput] = useState('')
  const [setupPinFirst, setSetupPinFirst] = useState('')
  const [setupPinStep, setSetupPinStep] = useState('create')
  const [setupPinError, setSetupPinError] = useState('')
  const [setupPinBusy, setSetupPinBusy] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [usernameBusy, setUsernameBusy] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState('')
  const [pinBusy, setPinBusy] = useState(false)
  const wasAuthenticated = useRef(false)
  const splashShown = useRef(false)
  const tourCheckedFor = useRef('')
  const nudgeCheckedFor = useRef('')
  const usernameCheckedFor = useRef('')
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

  // First-time username setup prompt (shown once if account has no username yet)
  useEffect(() => {
    if (splash || tour || authLoading || !isAuthenticated || !profile?.email || segments[0] === 'client') {
      return undefined
    }
    if (session?.username) {
      setUsernameModal(false)
      return undefined
    }
    const key = `tusk-username-prompt-skipped:${profile.email.toLowerCase()}`
    if (usernameCheckedFor.current === key) return undefined
    let skipped = false
    try { skipped = localStorage.getItem(key) === '1' } catch { skipped = false }
    if (skipped) {
      usernameCheckedFor.current = key
      return undefined
    }
    const suggested = profile.email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24)
    const t = setTimeout(() => {
      usernameCheckedFor.current = key
      setUsernameInput(suggested)
      setUsernameError('')
      setUsernameModal(true)
    }, 450)
    return () => clearTimeout(t)
  }, [splash, tour, authLoading, isAuthenticated, session?.username, profile?.email, segments])

  const handleTourFinish = () => {
    setTour(false)
    const email = (profile?.email || '').toLowerCase()
    const userSkipped = email ? (() => { try { return localStorage.getItem(`tusk-username-prompt-skipped:${email}`) === '1' } catch { return false } })() : false
    if (session?.username || userSkipped) {
      openPasscodeSetupIfNeeded()
    }
  }

  const openPasscodeSetupIfNeeded = () => {
    if (session?.passcodeEnabled || !profile?.email) return
    let skipped = false
    try { skipped = localStorage.getItem(`tusk-pin-setup-skipped:${profile.email.toLowerCase()}`) === '1' } catch { skipped = false }
    if (!skipped) {
      setSetupPinInput('')
      setSetupPinFirst('')
      setSetupPinStep('create')
      setSetupPinError('')
      setPasscodeSetupModal(true)
    }
  }

  const skipUsernameModal = () => {
    setUsernameModal(false)
    if (profile?.email) {
      try { localStorage.setItem(`tusk-username-prompt-skipped:${profile.email.toLowerCase()}`, '1') } catch { /* ignore */ }
    }
    openPasscodeSetupIfNeeded()
  }

  const skipPasscodeSetup = () => {
    setPasscodeSetupModal(false)
    if (profile?.email) {
      try { localStorage.setItem(`tusk-pin-setup-skipped:${profile.email.toLowerCase()}`, '1') } catch { /* ignore */ }
    }
  }

  const submitPinUnlock = async (event) => {
    event?.preventDefault?.()
    if (pinBusy || !pinInput.trim()) return
    setPinBusy(true)
    setPinError('')
    const res = await verifyPasscode(pinInput)
    setPinBusy(false)
    if (res?.error) {
      setPinError(res.error)
      return
    }
    setPinInput('')
  }

  const submitUsernameModal = async (event) => {
    event?.preventDefault?.()
    if (usernameBusy || !usernameInput.trim()) return
    setUsernameBusy(true)
    setUsernameError('')
    const res = await saveUsername(usernameInput)
    setUsernameBusy(false)
    if (res?.error) {
      setUsernameError(res.error)
      return
    }
    setUsernameModal(false)
    openPasscodeSetupIfNeeded()
  }

  const submitPasscodeSetup = async () => {
    if (setupPinBusy || setupPinInput.length < 4) return
    if (setupPinStep === 'create') {
      setSetupPinFirst(setupPinInput)
      setSetupPinInput('')
      setSetupPinError('')
      setSetupPinStep('confirm')
      return
    }
    if (setupPinInput !== setupPinFirst) {
      setSetupPinError('Passcodes do not match. Try again.')
      setSetupPinInput('')
      return
    }
    setSetupPinBusy(true)
    setSetupPinError('')
    const res = await savePasscode(setupPinInput)
    setSetupPinBusy(false)
    if (res?.error) {
      setSetupPinError(res.error)
      return
    }
    setSetupPinInput('')
    setSetupPinFirst('')
    setSetupPinStep('create')
    setPasscodeSetupModal(false)
  }

  // New free user welcome upgrade popup (shown once per account after splash + tour)
  useEffect(() => {
    if (authLoading || splash || tour || !isAuthenticated || hasPaidPlan || !profile?.email || segments[0] === 'client' || segments[0] === 'upgrade') {
      if (hasPaidPlan) setUpgradeModal(false)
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
  }, [authLoading, splash, tour, isAuthenticated, hasPaidPlan, profile?.email, segments])

  const dismissUpgradeModal = () => {
    setUpgradeModal(false)
    if (profile?.email) {
      try { localStorage.setItem(`${UPGRADE_NUDGE_KEY}:${profile.email.toLowerCase()}`, '1') } catch { /* ignore */ }
    }
  }

  const startUpgradeFromModal = async () => {
    if (upgradeBusy) return
    setUpgradeBusy(true)
    if (profile?.email) {
      try { localStorage.setItem(`${UPGRADE_NUDGE_KEY}:${profile.email.toLowerCase()}`, '1') } catch { /* ignore */ }
    }
    const result = await purchasePlan({ method: 'Xendit' })
    if (result?.redirecting) return
    setUpgradeBusy(false)
    if (!result?.error) dismissUpgradeModal()
  }

  useEffect(() => {
    const onReplayTour = () => setTour(true)
    const onPaymentUnlocked = () => setThankYouOpen(true)
    window.addEventListener('tusk:replay-tour', onReplayTour)
    window.addEventListener('tusk:payment-unlocked', onPaymentUnlocked)
    return () => {
      window.removeEventListener('tusk:replay-tour', onReplayTour)
      window.removeEventListener('tusk:payment-unlocked', onPaymentUnlocked)
    }
  }, [])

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
  const projectTab = root === 'projects' ? (query.tab || third || 'overview') : null
  const blockedProjectTab = projectTab && ['sharing', 'github', 'autopilot', 'assistant', 'tasks', 'updates', 'chat'].includes(projectTab)
  const allowedWhenUnpaid =
    !root ||
    root === 'overview' ||
    root === 'settings' ||
    root === 'tools' ||
    root === 'upgrade' ||
    root === 'projects' // project page allowed, but some tabs/actions are blocked below

  if (needsPayment && (!allowedWhenUnpaid || blockedProjectTab || root === 'roadmap' || root === 'tasks' || root === 'updates' || root === 'assistant' || root === 'github' || root === 'automations' || root === 'sharing')) {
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
    if (second === 'new') {
      page = <NewProject />
    } else if (second && third === 'tasks' && fourth) {
      page = <TaskDetail projectId={second} taskId={fourth} />
    } else {
      page = second ? <ProjectDetail projectId={second} tab={third} /> : <Projects />
    }
  } else if (root === 'roadmap') {
    page = <Roadmap />
  } else if (root === 'tasks') {
    page = second ? <TaskDetail taskId={second} /> : <Tasks />
  } else if (root === 'updates') {
    if (!second) page = <Updates />
    else if (second === 'new') page = <UpdateEditor />
    else page = <UpdateEditor updateId={second} />
  } else if (root === 'github') {
    page = <GithubActivity />
  } else if (root === 'automations') {
    page = <Automations />
  } else if (root === 'assistant') {
    page = <Assistant />
  } else if (root === 'sharing') {
    page = <Sharing />
  } else if (root === 'tools') {
    page = <ToolsPage />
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

  if (isAuthenticated && !isClientView && session?.passcodeEnabled && !pinUnlocked) {
    return (
      <div className="auth-shell" style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', padding: 20 }}>
        <div className="card" style={{ width: 'min(400px, 100%)', padding: '26px 24px', gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 8 }}>
            <span className="settings-head__icon" style={{ width: 44, height: 44 }}>
              <Lock size={20} aria-hidden="true" />
            </span>
            <h1 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>Enter your passcode</h1>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Signed in as <strong>{profile?.email || session?.email}</strong>. Enter your 4–6 digit PIN to unlock Tusk.
            </p>
          </div>
          <PinPad
            value={pinInput}
            onChange={(val) => {
              setPinInput(val)
              setPinError('')
            }}
            onSubmit={submitPinUnlock}
            disabled={pinBusy}
            error={pinError}
            hint="Enter 4 to 6 digits using the keypad or keyboard."
            label="Unlock passcode"
          />
          <button
            type="button"
            className="btn btn--primary"
            style={{ width: '100%' }}
            disabled={pinBusy || pinInput.length < 4}
            onClick={submitPinUnlock}
          >
            {pinBusy ? 'Verifying…' : 'Unlock workspace'}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            style={{ width: '100%' }}
            onClick={() => {
              setPinInput('')
              setPinError('')
              logout()
            }}
          >
            Sign out
          </button>
        </div>
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </div>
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
      <AnimatePresence>{tour ? <MascotTour email={profile?.email || ''} onFinish={handleTourFinish} /> : null}</AnimatePresence>
      <AnimatePresence>{thankYouOpen ? <ThankYouOverlay name={profile?.name || ''} onDone={() => setThankYouOpen(false)} /> : null}</AnimatePresence>
      <AnimatePresence>{splash ? <SplashScreen onDone={() => setSplash(false)} /> : null}</AnimatePresence>
      <Modal
        open={usernameModal && !session?.username}
        onClose={skipUsernameModal}
        title="Claim your Tusk @username"
        description="Choose a unique username so teammates can invite you to collaborate on projects."
        footer={
          <>
            <span className="modal__footer-spacer" />
            <button type="button" className="btn btn--secondary" onClick={skipUsernameModal} disabled={usernameBusy}>
              Skip for now
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={submitUsernameModal}
              disabled={usernameBusy || !usernameInput.trim()}
            >
              {usernameBusy ? 'Saving…' : 'Save username'}
            </button>
          </>
        }
      >
        <form className="form" onSubmit={submitUsernameModal}>
          <div className="field">
            <label className="field__label" htmlFor="setup-username">Username</label>
            <div className="input-with-icon">
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: 'var(--text-tertiary)', fontSize: 13 }}>@</span>
              <input
                id="setup-username"
                className="input input--mono"
                style={{ paddingLeft: 28 }}
                value={usernameInput}
                onChange={(e) => {
                  setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                  setUsernameError('')
                }}
                placeholder="your.username"
                maxLength={24}
                autoFocus
              />
            </div>
            {usernameError ? (
              <p className="field__error" role="alert">{usernameError}</p>
            ) : (
              <p className="field__hint">3–24 characters (letters, numbers, dots, underscores, hyphens). You can change it anytime in Settings.</p>
            )}
          </div>
        </form>
      </Modal>

      <Modal
        open={passcodeSetupModal && !session?.passcodeEnabled}
        onClose={skipPasscodeSetup}
        title={setupPinStep === 'confirm' ? 'Confirm your passcode' : 'Set a login passcode'}
        description={
          setupPinStep === 'confirm'
            ? 'Re-enter the same PIN to make sure it matches.'
            : 'Add a 4 to 6 digit PIN for quick extra security after Google Sign-In.'
        }
        footer={
          <>
            {setupPinStep === 'confirm' ? (
              <button
                type="button"
                className="btn btn--ghost"
                disabled={setupPinBusy}
                onClick={() => {
                  setSetupPinStep('create')
                  setSetupPinInput('')
                  setSetupPinFirst('')
                  setSetupPinError('')
                }}
              >
                Back
              </button>
            ) : null}
            <span className="modal__footer-spacer" />
            <button type="button" className="btn btn--secondary" onClick={skipPasscodeSetup} disabled={setupPinBusy}>
              Skip for now
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={submitPasscodeSetup}
              disabled={setupPinBusy || setupPinInput.length < 4}
            >
              {setupPinBusy ? 'Saving…' : setupPinStep === 'confirm' ? 'Confirm & save' : 'Continue'}
            </button>
          </>
        }
      >
        <PinPad
          value={setupPinInput}
          onChange={(val) => {
            setSetupPinInput(val)
            setSetupPinError('')
          }}
          onSubmit={submitPasscodeSetup}
          disabled={setupPinBusy}
          error={setupPinError}
          hint={
            setupPinStep === 'confirm'
              ? 'Re-enter your 4–6 digit PIN to confirm.'
              : 'Tap the keypad or type 4–6 digits on your keyboard.'
          }
          label={setupPinStep === 'confirm' ? 'Confirm login passcode' : 'Set login passcode'}
        />
      </Modal>

      <Modal
        open={upgradeModal && !hasPaidPlan && !usernameModal && !passcodeSetupModal}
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
      <GlobalLoading />
      <Workspace />
    </AppProvider>
  )
}
