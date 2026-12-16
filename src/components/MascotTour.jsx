import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Bell, BellOff, Compass, Monitor, Moon, PanelLeft, PanelLeftClose, Sun, X } from 'lucide-react'
import mascot from '../assets/mascot.webp'
import { useApp } from '../state/store'

export const TOUR_KEY = 'tusk-tour-v1'

const QUESTIONS = [
  {
    id: 'theme',
    ask: (name) =>
      `Hey ${name}! I'm Tusk. Before we jump in, let's set up your workspace together. Which theme feels best to you?`,
    options: [
      {
        label: 'Light',
        reply: 'Light theme, please',
        ack: 'Crisp and bright! You can already see it behind us.',
        icon: Sun,
        apply: ({ setTheme }) => setTheme('light'),
      },
      {
        label: 'Dark',
        reply: 'Dark theme',
        ack: 'Sleek and easy on the eyes — applied!',
        icon: Moon,
        apply: ({ setTheme }) => setTheme('dark'),
      },
      {
        label: 'Match system',
        reply: 'Match my device',
        ack: "Smart choice, I'll follow your device theme.",
        icon: Monitor,
        apply: ({ setTheme }) => setTheme('system'),
      },
    ],
  },
  {
    id: 'sidebar',
    ask: () => 'Next up — how do you like your sidebar?',
    options: [
      {
        label: 'Full with labels',
        reply: 'Full sidebar with labels',
        ack: 'Got it — everything labeled and easy to spot.',
        icon: PanelLeft,
        apply: ({ setPreferences }) => setPreferences((p) => ({ ...p, compactSidebar: false })),
      },
      {
        label: 'Compact icons',
        reply: 'Compact icons',
        ack: 'Nice, more room for your workspace!',
        icon: PanelLeftClose,
        apply: ({ setPreferences }) => setPreferences((p) => ({ ...p, compactSidebar: true })),
      },
    ],
  },
  {
    id: 'alerts',
    ask: () => 'Last one: want me to nudge you about upcoming tasks and digests?',
    options: [
      {
        label: 'Yes, keep me posted',
        reply: 'Yes, keep me posted',
        ack: "On it — I'll keep task alerts and digests turned on.",
        icon: Bell,
        apply: ({ setPreferences }) =>
          setPreferences((p) => ({ ...p, taskAlerts: true, emailDigest: true })),
      },
      {
        label: 'Quiet mode',
        reply: 'Keep it quiet for now',
        ack: 'Peace and quiet it is. No nudges.',
        icon: BellOff,
        apply: ({ setPreferences }) =>
          setPreferences((p) => ({ ...p, taskAlerts: false, emailDigest: false })),
      },
    ],
  },
]

const TOUR_STEPS = [
  {
    selector: '[data-tour="create-project"]',
    title: 'Import or create a project',
    text: 'Connect a GitHub repo so Tusk AI reads your README & codebase, or set up a project manually.',
  },
  {
    selector: '[data-tour="sidebar-projects"]',
    title: 'Milestones, AI & team invites',
    text: 'Draft codebase-aware tasks with Groq AI, invite devs by @username, and share a live Client Portal.',
  },
  {
    selector: '[data-tour="sidebar-roadmap"]',
    title: 'Interactive Project Mind Map',
    text: 'Visualize releases, phases, and tasks as a connected mind map — zoom, pan, or go full screen.',
  },
  {
    selector: '[data-tour="sidebar-tasks"]',
    title: 'Tasks & Whiteboard Board',
    text: 'Track tasks grouped by milestone or switch to the zoomable whiteboard canvas.',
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

function placeTooltip(rect) {
  const bubbleW = 300
  const pad = 12
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (!rect) {
    const w = Math.min(bubbleW, vw - 32)
    return { top: Math.max(90, vh / 2 - 140), left: (vw - w) / 2, w, hole: null }
  }
  const hole = {
    top: Math.max(6, rect.top - pad),
    left: Math.max(6, rect.left - pad),
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  }
  const spaceRight = vw - (rect.left + rect.width)
  const spaceBelow = vh - (rect.top + rect.height)
  let top
  let left
  if (spaceRight > bubbleW + 40 && vh > 320) {
    top = Math.max(80, rect.top - 10)
    left = rect.left + rect.width + 24
  } else if (spaceBelow > 240) {
    top = rect.top + rect.height + 24
    left = Math.max(12, Math.min(rect.left - 20, vw - bubbleW - 12))
  } else {
    top = Math.max(80, rect.top - 220)
    left = Math.max(12, Math.min(rect.left - 20, vw - bubbleW - 12))
  }
  top = Math.max(70, Math.min(top, vh - 260))
  left = Math.max(10, Math.min(left, vw - bubbleW - 10))
  return { top, left, w: bubbleW, hole }
}

export function MascotTour({ onFinish, email = '' }) {
  const { profile, setTheme, setPreferences } = useApp()
  const firstName = (profile?.name || 'there').trim().split(/\s+/)[0]
  const [phase, setPhase] = useState('chat')
  const [step, setStep] = useState(0)
  const [tourIndex, setTourIndex] = useState(0)
  const [rect, setRect] = useState(null)
  const [messages, setMessages] = useState(() => [
    { id: 'q-0', from: 'tusk', text: QUESTIONS[0].ask(firstName) },
  ])
  const threadRef = useRef(null)
  const chatDone = step >= QUESTIONS.length
  const current = QUESTIONS[step]
  const tourStep = TOUR_STEPS[tourIndex]

  const finish = useCallback(() => {
    try {
      localStorage.setItem(TOUR_KEY, '1')
      if (email) localStorage.setItem(`${TOUR_KEY}:${email.toLowerCase()}`, '1')
    } catch { /* ignore */ }
    onFinish()
  }, [email, onFinish])

  useEffect(() => {
    const el = threadRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') finish()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finish])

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

  const pos = useMemo(() => placeTooltip(rect), [rect])

  const choose = (option) => {
    option.apply({ setTheme, setPreferences })
    const nextStep = step + 1
    const nextMessages = [
      { id: `u-${step}`, from: 'user', text: option.reply },
      { id: `a-${step}`, from: 'tusk', text: option.ack },
    ]
    if (nextStep < QUESTIONS.length) {
      nextMessages.push({
        id: `q-${nextStep}`,
        from: 'tusk',
        text: QUESTIONS[nextStep].ask(firstName),
      })
    } else {
      nextMessages.push({
        id: 'done',
        from: 'tusk',
        text: 'All set! You can change any of these in Settings anytime. Want a quick tour of the workspace, or skip it?',
      })
    }
    setMessages((prev) => [...prev, ...nextMessages])
    setStep(nextStep)
  }

  if (phase === 'tour') {
    const isLast = tourIndex === TOUR_STEPS.length - 1
    return (
      <motion.div
        className="tour-spotlight"
        role="dialog"
        aria-modal="true"
        aria-label="Workspace tour"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <div
          className="tour-hole"
          style={
            pos.hole || {
              top: -20,
              left: -20,
              width: 1,
              height: 1,
              boxShadow: '0 0 0 9999px rgba(8,12,24,0.62)',
            }
          }
          aria-hidden="true"
        />
        <motion.div
          className="tour-mascot"
          style={{ top: pos.top, left: pos.left, width: pos.w }}
          key={tourIndex}
          initial={{ opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        >
          <img src={mascot} alt="Tusk mascot" className="tour-mascot__img" draggable="false" />
          <div className="tour-mascot__bubble">
            <b>{tourStep.title}</b>
            <p>{tourStep.text}</p>
            <div className="tour-mascot__actions">
              <button
                type="button"
                className="tour-mascot__btn"
                onClick={isLast ? finish : () => setTourIndex((i) => i + 1)}
              >
                {isLast ? 'Finish' : 'Next'}
              </button>
              <button type="button" className="tour-mascot__btn tour-mascot__btn--ghost" onClick={finish}>
                Skip tour
              </button>
            </div>
            <div className="tour-chat__dots" aria-hidden="true">
              {TOUR_STEPS.map((s, i) => (
                <span key={s.selector} className={i === tourIndex ? 'is-on' : ''} />
              ))}
            </div>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  return (
    <motion.div
      className="tour-layer"
      role="dialog"
      aria-modal="true"
      aria-label="Set up your preferences with Tusk"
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
        <div className="tour-stage__mascot">
          <img src={mascot} alt="Tusk mascot" className="tour-stage__img" draggable="false" />
        </div>

        <div className="tour-chat">
          <div className="tour-chat__head">
            <div className="tour-chat__who">
              <div>
                <b>Tusk</b>
                <span>Workspace setup</span>
              </div>
            </div>
            <button type="button" className="tour-chat__skip" onClick={finish} aria-label="Skip setup">
              Skip <X size={14} aria-hidden="true" />
            </button>
          </div>

        <div className="tour-chat__thread" ref={threadRef}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              className={`tour-chat__msg tour-chat__msg--${msg.from}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              {msg.text}
            </motion.div>
          ))}
        </div>

        <div className="tour-chat__foot">
          {chatDone ? (
            <div className="tour-chat__finish">
              <button
                type="button"
                className="tour-chat__done"
                onClick={() => {
                  setTourIndex(0)
                  setPhase('tour')
                }}
              >
                <Compass size={15} aria-hidden="true" />
                Take a quick tour
              </button>
              <button type="button" className="tour-chat__skip-btn" onClick={finish}>
                Skip tour
              </button>
            </div>
          ) : (
            <div className="tour-chat__choices" role="group" aria-label="Your reply">
              {current.options.map((opt) => {
                const Icon = opt.icon
                return (
                  <button
                    key={opt.label}
                    type="button"
                    className="tour-chat__chip"
                    onClick={() => choose(opt)}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {opt.label}
                  </button>
                )
              })}
            </div>
          )}
          <div className="tour-chat__dots" aria-hidden="true">
            {QUESTIONS.map((q, i) => (
              <span key={q.id} className={i === Math.min(step, QUESTIONS.length - 1) ? 'is-on' : ''} />
            ))}
          </div>
        </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
