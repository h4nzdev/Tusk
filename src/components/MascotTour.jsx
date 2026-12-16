import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Compass,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  Monitor,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Quote,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import mascot from '../assets/mascot.webp'
import { authService, getAuthToken } from '../services'
import { useApp } from '../state/store'
import { Badge, Field, Switch } from './ui'

export const TOUR_KEY = 'tusk-tour-v1'

const AI_SETUP_MODULES = [
  { key: 'chat', label: 'Workspace AI Chat', description: 'Ask about projects, tasks, milestones & updates.' },
  { key: 'commitChecks', label: 'Push & Commit Smart Checks', description: 'Detect completed tasks & draft client updates from commits.' },
  { key: 'taskDrafting', label: 'AI Task & Milestone Drafting', description: 'Draft structured tasks & milestone plans from your codebase.' },
  { key: 'repoAnalysis', label: 'GitHub Codebase Analysis', description: 'Read README, package.json & key files on project import.' },
  { key: 'clientPortalAi', label: 'Client Portal AI', description: 'Let clients use AI Q&A and task drafting on shared links.' },
]

const SETUP_STEPS = ['username', 'workspace', 'ai', 'author']

const TOUR_STEPS = [
  {
    selector: '.hero-task, .page-head',
    text: 'Follow my cursor! This is Home — your next focus task, project spotlight, and daily streak.',
  },
  {
    selector: '[data-tour="sidebar-projects"]',
    text: 'Projects — import a GitHub repo so AI reads your codebase, or invite devs by @username.',
  },
  {
    selector: '[data-tour="sidebar-roadmap"]',
    text: 'Roadmap — visualize releases, phases, and tasks as an interactive full-screen Mind Map.',
  },
  {
    selector: '[data-tour="sidebar-tasks"]',
    text: 'Tasks — manage work on a project & milestone Kanban whiteboard or clean list view.',
  },
  {
    selector: '[data-tour="sidebar-assistant"]',
    text: 'AI Assistant — detects pushed commits to complete tasks or draft client updates for you.',
  },
  {
    selector: '[data-tour="sidebar-sharing"]',
    text: 'Shared Access — give clients a live Socket.IO portal with passcode & view-only controls.',
  },
]

function getRect(selector) {
  if (!selector) return null
  const el = document.querySelector(selector)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return null
  return { top: r.top, left: r.left, width: r.width, height: r.height }
}

function computeCursorTarget(rect) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  if (!rect) {
    return { x: Math.round(vw * 0.38), y: Math.round(vh * 0.36), flipX: false, flipY: false, ring: null }
  }
  const pad = 6
  const ring = {
    top: Math.max(4, rect.top - pad),
    left: Math.max(4, rect.left - pad),
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  }
  const isWide = rect.width > 320
  const rawX = isWide ? rect.left + Math.min(240, rect.width * 0.42) : rect.left + Math.min(rect.width * 0.72, 150)
  const rawY = isWide ? rect.top + Math.min(130, rect.height * 0.55) : rect.top + rect.height * 0.62
  const x = Math.max(24, Math.min(Math.round(rawX), vw - 36))
  const y = Math.max(24, Math.min(Math.round(rawY), vh - 36))
  const flipX = x + 355 > vw
  const flipY = y + 150 > vh
  return { x, y, flipX, flipY, ring }
}

export function MascotTour({ onFinish, email = '' }) {
  const {
    profile,
    session,
    theme,
    setTheme,
    preferences,
    setPreferences,
    saveUsername,
    aiModules,
    updateAiModules,
    setAiUsage,
    toast,
  } = useApp()

  const firstName = (profile?.name || 'there').trim().split(/\s+/)[0]
  const suggestedUsername = useMemo(() => {
    if (session?.username) return session.username
    const base = (email || profile?.email || '').split('@')[0]
    return base.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24)
  }, [session?.username, email, profile?.email])

  const [phase, setPhase] = useState('setup')
  const [stepIndex, setStepIndex] = useState(0)
  const [usernameInput, setUsernameInput] = useState(suggestedUsername)
  const [usernameBusy, setUsernameBusy] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [groqKeyInput, setGroqKeyInput] = useState('')
  const [showGroqKey, setShowGroqKey] = useState(false)
  const [groqKeyBusy, setGroqKeyBusy] = useState(false)
  const [groqKeyError, setGroqKeyError] = useState('')
  const [tourIndex, setTourIndex] = useState(0)
  const [rect, setRect] = useState(null)
  const [typedCount, setTypedCount] = useState(0)

  const currentStepId = SETUP_STEPS[stepIndex] || 'username'
  const tourStep = TOUR_STEPS[tourIndex]

  const finish = useCallback(() => {
    try {
      localStorage.setItem(TOUR_KEY, '1')
      if (email) localStorage.setItem(`${TOUR_KEY}:${email.toLowerCase()}`, '1')
    } catch { /* ignore */ }
    onFinish()
  }, [email, onFinish])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') finish()
      else if (phase === 'tour' && (e.key === 'ArrowRight' || e.key === 'Enter')) {
        e.preventDefault()
        if (tourIndex >= TOUR_STEPS.length - 1) finish()
        else setTourIndex((i) => i + 1)
      } else if (phase === 'tour' && e.key === 'ArrowLeft' && tourIndex > 0) {
        e.preventDefault()
        setTourIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finish, phase, tourIndex])

  useEffect(() => {
    if (phase !== 'tour' || !tourStep) return undefined
    setTypedCount(0)
    const fullLen = tourStep.text.length
    const timer = setInterval(() => {
      setTypedCount((n) => {
        if (n >= fullLen) {
          clearInterval(timer)
          return fullLen
        }
        return n + 2
      })
    }, 18)
    return () => clearInterval(timer)
  }, [phase, tourIndex, tourStep])

  useEffect(() => {
    if (phase !== 'tour' || !tourStep) return undefined
    const measure = () => setRect(getRect(tourStep.selector))
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    const t = setInterval(measure, 350)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      clearInterval(t)
    }
  }, [phase, tourStep])

  const target = useMemo(() => computeCursorTarget(rect), [rect])

  const handleUsernameNext = async (skip = false) => {
    if (usernameBusy) return
    const cleanEmail = (email || profile?.email || '').toLowerCase()
    if (skip) {
      if (cleanEmail) {
        try { localStorage.setItem(`tusk-username-prompt-skipped:${cleanEmail}`, '1') } catch { /* ignore */ }
      }
      setUsernameError('')
      setStepIndex(1)
      return
    }
    const clean = usernameInput.trim().replace(/^@+/, '').toLowerCase()
    if (!clean) {
      setUsernameError('Enter a username or click Skip for now.')
      return
    }
    if (clean === session?.username) {
      setUsernameError('')
      setStepIndex(1)
      return
    }
    setUsernameBusy(true)
    setUsernameError('')
    const res = await saveUsername(clean)
    setUsernameBusy(false)
    if (res?.error) {
      setUsernameError(res.error)
      return
    }
    setStepIndex(1)
  }

  const handleAiNext = async (skipKey = false) => {
    if (groqKeyBusy) return
    const key = skipKey ? '' : groqKeyInput.trim()
    if (key) {
      if (!key.startsWith('gsk_') || key.length < 20) {
        setGroqKeyError('Enter a valid Groq API key (starts with gsk_).')
        return
      }
      if (getAuthToken()) {
        setGroqKeyBusy(true)
        setGroqKeyError('')
        try {
          const res = await authService.saveGroqKey(key)
          if (res?.user?.aiUsage) setAiUsage(res.user.aiUsage)
          toast('Groq API key saved', 'success', 'Unlimited AI requests unlocked.')
        } catch (err) {
          setGroqKeyBusy(false)
          setGroqKeyError(err.message || 'Could not save Groq API key.')
          return
        }
        setGroqKeyBusy(false)
      }
    }
    setGroqKeyInput('')
    setStepIndex(3)
  }

  if (phase === 'tour' && tourStep) {
    const isLast = tourIndex === TOUR_STEPS.length - 1
    const shownText = tourStep.text.slice(0, typedCount)
    const typing = typedCount < tourStep.text.length
    return (
      <motion.div
        className="cursor-tour-layer"
        role="dialog"
        aria-modal="false"
        aria-label="Follow my cursor workspace tour"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {target.ring ? (
          <div
            className="cursor-tour-ring"
            style={{
              top: target.ring.top,
              left: target.ring.left,
              width: target.ring.width,
              height: target.ring.height,
            }}
            aria-hidden="true"
          />
        ) : null}

        <motion.div
          className="cursor-tour-actor"
          initial={false}
          animate={{ x: target.x, y: target.y }}
          transition={{ type: 'spring', stiffness: 170, damping: 24, mass: 0.85 }}
        >
          <motion.svg
            className="cursor-tour-pointer"
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            key={`ptr-${tourIndex}`}
            initial={{ scale: 1 }}
            animate={{ scale: [1, 0.86, 1] }}
            transition={{ duration: 0.32, delay: 0.22 }}
          >
            <path
              d="M4.2 3.4L23.6 11.5C24.9 12.05 24.82 13.92 23.47 14.35L15.2 16.98L12.15 24.98C11.65 26.29 9.79 26.25 9.35 24.91L3.02 5.45C2.63 4.24 3.03 2.91 4.2 3.4Z"
              fill="#1d63ff"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </motion.svg>

          <div
            className={`cursor-tour-pill ${target.flipX ? 'is-flip-x' : ''} ${target.flipY ? 'is-flip-y' : ''}`.trim()}
          >
            <div className="cursor-tour-pill__head">
              <img src={mascot} alt="" className="cursor-tour-pill__avatar" draggable="false" />
              <span className="cursor-tour-pill__name">Tusk</span>
              <span className="cursor-tour-pill__step">{tourIndex + 1} / {TOUR_STEPS.length}</span>
            </div>
            <p className="cursor-tour-pill__text">
              {shownText}
              {typing ? <span className="cursor-tour-pill__caret" aria-hidden="true" /> : null}
            </p>
            <div className="cursor-tour-pill__actions">
              <button type="button" className="cursor-tour-pill__skip" onClick={finish}>
                Skip tour
              </button>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {tourIndex > 0 ? (
                  <button
                    type="button"
                    className="cursor-tour-pill__skip"
                    onClick={() => setTourIndex((i) => Math.max(0, i - 1))}
                  >
                    Back
                  </button>
                ) : null}
                <button
                  type="button"
                  className="cursor-tour-pill__btn"
                  onClick={isLast ? finish : () => setTourIndex((i) => i + 1)}
                >
                  {isLast ? 'Done ✓' : 'Follow →'}
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  const activeAiCount = AI_SETUP_MODULES.filter((m) => aiModules?.[m.key] !== false).length
  const allAiOn = activeAiCount === AI_SETUP_MODULES.length

  return (
    <motion.div
      className="tour-layer"
      role="dialog"
      aria-modal="true"
      aria-label="Set up your workspace preferences"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="tour-stage"
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 280, damping: 26 }}
      >
        {/* Clean centered input-based preference card */}
        <div className="tour-chat" style={{ borderRadius: 24 }}>
          <div className="tour-chat__head" style={{ borderRadius: '23px 23px 0 0' }}>
            <div className="tour-chat__who">
              <div>
                <b>Welcome to Tusk, {firstName}</b>
                <span>
                  Step {stepIndex + 1} of {SETUP_STEPS.length} ·{' '}
                  {currentStepId === 'username'
                    ? 'Claim your @username'
                    : currentStepId === 'workspace'
                      ? 'Workspace preferences'
                      : currentStepId === 'ai'
                        ? 'AI modules & Groq API key'
                        : 'A note from the creator'}
                </span>
              </div>
            </div>
            <button type="button" className="tour-chat__skip" onClick={finish} aria-label="Skip setup">
              Skip <X size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="tour-chat__thread" style={{ gap: 14 }}>
            {currentStepId === 'username' ? (
              <form
                className="form"
                onSubmit={(e) => {
                  e.preventDefault()
                  handleUsernameNext(false)
                }}
              >
                <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>
                  First, pick your unique Tusk handle so teammates can invite you to collaborate on projects.
                </p>
                <Field
                  label="Your @username"
                  htmlFor="setup-pref-username"
                  hint="3–24 characters using letters, numbers, dots, underscores, or hyphens."
                >
                  <div className="input-with-icon">
                    <AtSign
                      size={14}
                      aria-hidden="true"
                      style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }}
                    />
                    <input
                      id="setup-pref-username"
                      className="input input--mono"
                      style={{ paddingLeft: 32 }}
                      value={usernameInput}
                      onChange={(e) => {
                        setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
                        if (usernameError) setUsernameError('')
                      }}
                      placeholder="your.username"
                      maxLength={24}
                      autoFocus
                    />
                  </div>
                </Field>
                {usernameError ? (
                  <p className="field__error" role="alert" style={{ margin: 0 }}>{usernameError}</p>
                ) : null}
              </form>
            ) : null}

            {currentStepId === 'workspace' ? (
              <div className="form" style={{ gap: 16 }}>
                <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5 }}>
                  Customize how your workspace looks and notifies you. Everything updates live right behind this window.
                </p>

                <div className="field">
                  <span className="field__label">Appearance theme</span>
                  <div className="tour-chat__choices" role="radiogroup" aria-label="Appearance theme">
                    {[
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'dark', label: 'Dark', icon: Moon },
                      { id: 'system', label: 'Match system', icon: Monitor },
                    ].map((opt) => {
                      const Icon = opt.icon
                      const active = theme === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className="tour-chat__chip"
                          style={
                            active
                              ? {
                                  borderColor: 'var(--blue)',
                                  background: 'var(--blue-soft)',
                                  color: 'var(--blue)',
                                }
                              : undefined
                          }
                          onClick={() => setTheme(opt.id)}
                        >
                          <Icon size={15} aria-hidden="true" />
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="field">
                  <span className="field__label">Sidebar layout</span>
                  <div className="tour-chat__choices" role="radiogroup" aria-label="Sidebar layout">
                    {[
                      { id: false, label: 'Full with labels', icon: PanelLeft },
                      { id: true, label: 'Compact icons', icon: PanelLeftClose },
                    ].map((opt) => {
                      const Icon = opt.icon
                      const active = Boolean(preferences.compactSidebar) === opt.id
                      return (
                        <button
                          key={String(opt.id)}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className="tour-chat__chip"
                          style={
                            active
                              ? {
                                  borderColor: 'var(--blue)',
                                  background: 'var(--blue-soft)',
                                  color: 'var(--blue)',
                                }
                              : undefined
                          }
                          onClick={() => setPreferences((p) => ({ ...p, compactSidebar: opt.id }))}
                        >
                          <Icon size={15} aria-hidden="true" />
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="settings-list">
                  <Switch
                    checked={Boolean(preferences.taskAlerts)}
                    onChange={(val) => setPreferences((p) => ({ ...p, taskAlerts: val }))}
                    label="Overdue & upcoming task alerts"
                    description="Show in-app reminders when tasks approach or pass their due date."
                  />
                  <Switch
                    checked={Boolean(preferences.emailDigest)}
                    onChange={(val) => setPreferences((p) => ({ ...p, emailDigest: val }))}
                    label="Project & client email digests"
                    description="Keep email alerts enabled for client messages and project updates."
                  />
                </div>
              </div>
            ) : null}

            {currentStepId === 'ai' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                    <Sparkles size={14} aria-hidden="true" /> AI Modules &amp; Token Saver
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <Badge tone={activeAiCount > 0 ? 'green' : 'gray'} dot>
                      {activeAiCount}/{AI_SETUP_MODULES.length} active
                    </Badge>
                    <button
                      type="button"
                      className="link-btn"
                      style={{ fontSize: 12 }}
                      onClick={() => {
                        const nextVal = !allAiOn
                        updateAiModules({
                          chat: nextVal,
                          commitChecks: nextVal,
                          taskDrafting: nextVal,
                          repoAnalysis: nextVal,
                          clientPortalAi: nextVal,
                        })
                      }}
                    >
                      {allAiOn ? 'Pause all' : 'Enable all'}
                    </button>
                  </div>
                </div>

                <div className="settings-list" style={{ gap: 6 }}>
                  {AI_SETUP_MODULES.map((m) => (
                    <Switch
                      key={m.key}
                      checked={aiModules?.[m.key] !== false}
                      onChange={(val) => updateAiModules({ [m.key]: val })}
                      label={m.label}
                      description={m.description}
                    />
                  ))}
                </div>

                <div style={{ borderTop: '1px solid var(--separator)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <label htmlFor="tour-groq-key" style={{ fontSize: 12.5, fontWeight: 650, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <KeyRound size={12} aria-hidden="true" /> Groq API Key <span className="muted" style={{ fontWeight: 400 }}>(optional · unlimited AI)</span>
                    </label>
                    {session?.groqKeyConfigured ? <Badge tone="green" dot>Key saved</Badge> : null}
                  </div>
                  <div className="input-with-action">
                    <input
                      id="tour-groq-key"
                      className="input input--mono"
                      style={{ height: 36, fontSize: 12.5 }}
                      type={showGroqKey ? 'text' : 'password'}
                      value={groqKeyInput}
                      onChange={(e) => {
                        setGroqKeyInput(e.target.value)
                        if (groqKeyError) setGroqKeyError('')
                      }}
                      placeholder={session?.groqKeyConfigured ? 'Saved (paste a new gsk_... key to replace)' : 'gsk_...'}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="input-action"
                      onClick={() => setShowGroqKey((v) => !v)}
                      aria-label={showGroqKey ? 'Hide API key' : 'Show API key'}
                    >
                      {showGroqKey ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                    </button>
                  </div>
                  {groqKeyError ? (
                    <p className="field__error" role="alert" style={{ margin: 0, fontSize: 11.5 }}>{groqKeyError}</p>
                  ) : (
                    <p className="muted" style={{ margin: 0, fontSize: 11.5 }}>
                      AES-256-GCM encrypted. Includes 5 free requests/day without a key, or grab a free key at{' '}
                      <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="link-btn">
                        console.groq.com/keys
                      </a>
                      .
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            {currentStepId === 'author' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div
                  style={{
                    padding: '16px 18px',
                    borderRadius: 16,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <Quote size={18} aria-hidden="true" style={{ color: 'var(--blue)' }} />
                  <p style={{ margin: 0, fontSize: 14.5, fontWeight: 600, lineHeight: 1.55, color: 'var(--text)' }}>
                    “Stay curious, keep shipping, and build things that genuinely make someone’s day easier — every great product starts as one student’s brave experiment.”
                  </p>
                  <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
                    Thank you so much for choosing and trying <strong>Tusk</strong>. Your support means the world as I keep learning, iterating, and building something truly useful for developers and their clients.
                  </p>
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 10,
                      borderTop: '1px solid var(--separator)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>
                        Hanz Christian Angelo G. Magbal
                      </p>
                      <p className="muted" style={{ margin: '2px 0 0', fontSize: 12 }}>
                        4th Year BSIT · Passionate to build something useful &amp; forever curious
                      </p>
                    </div>
                    <Badge tone="blue"><Heart size={11} aria-hidden="true" /> Creator of Tusk</Badge>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="tour-chat__foot" style={{ borderRadius: '0 0 23px 23px' }}>
            {currentStepId === 'username' ? (
              <div className="tour-chat__finish">
                <button
                  type="button"
                  className="tour-chat__skip-btn"
                  disabled={usernameBusy}
                  onClick={() => handleUsernameNext(true)}
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  className="tour-chat__done"
                  disabled={usernameBusy}
                  onClick={() => handleUsernameNext(false)}
                >
                  {usernameBusy ? 'Saving…' : 'Save & continue'}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : currentStepId === 'workspace' ? (
              <div className="tour-chat__finish">
                <button
                  type="button"
                  className="tour-chat__skip-btn"
                  onClick={() => setStepIndex(0)}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back
                </button>
                <button
                  type="button"
                  className="tour-chat__done"
                  onClick={() => setStepIndex(2)}
                >
                  Continue
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : currentStepId === 'ai' ? (
              <div className="tour-chat__finish">
                <button
                  type="button"
                  className="tour-chat__skip-btn"
                  disabled={groqKeyBusy}
                  onClick={() => setStepIndex(1)}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back
                </button>
                {groqKeyInput.trim() ? (
                  <button
                    type="button"
                    className="tour-chat__skip-btn"
                    disabled={groqKeyBusy}
                    onClick={() => handleAiNext(true)}
                  >
                    Skip key (5/day)
                  </button>
                ) : null}
                <button
                  type="button"
                  className="tour-chat__done"
                  disabled={groqKeyBusy}
                  onClick={() => handleAiNext(false)}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  {groqKeyBusy ? 'Saving…' : groqKeyInput.trim() ? 'Save key & continue' : 'Continue'}
                </button>
              </div>
            ) : (
              <div className="tour-chat__finish">
                <button
                  type="button"
                  className="tour-chat__skip-btn"
                  onClick={() => setStepIndex(2)}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back
                </button>
                <button
                  type="button"
                  className="tour-chat__done"
                  onClick={() => {
                    setTourIndex(0)
                    setPhase('tour')
                  }}
                >
                  <Compass size={15} aria-hidden="true" />
                  Follow my cursor tour
                </button>
                <button type="button" className="tour-chat__skip-btn" onClick={finish}>
                  Start using Tusk
                </button>
              </div>
            )}

            <div className="tour-chat__dots" aria-hidden="true">
              {SETUP_STEPS.map((id, i) => (
                <span key={id} className={i === stepIndex ? 'is-on' : ''} />
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Little Tusk anchored at the bottom pointing up toward the preference inputs */}
      <div className="tour-bottom-mascot" aria-hidden="true">
        <img src={mascot} alt="" className="tour-bottom-mascot__img" draggable="false" />
      </div>
    </motion.div>
  )
}
