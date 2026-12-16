import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check } from 'lucide-react'

const STEPS = [
  { count: 12, label: 'Syncing projects' },
  { count: 38, label: 'Loading milestones' },
  { count: 74, label: 'Organizing tasks' },
  { count: 100, label: 'Workspace ready' },
]

export function SplashScreen({ onDone }) {
  const reduced = useReducedMotion()
  const [stepIndex, setStepIndex] = useState(reduced ? STEPS.length - 1 : 0)

  useEffect(() => {
    if (reduced) return undefined
    const timers = [
      setTimeout(() => setStepIndex(1), 180),
      setTimeout(() => setStepIndex(2), 420),
      setTimeout(() => setStepIndex(3), 700),
    ]
    return () => timers.forEach(clearTimeout)
  }, [reduced])

  const current = STEPS[stepIndex]
  const done = stepIndex === STEPS.length - 1

  return (
    <motion.div
      className="splash"
      role="status"
      aria-label="Loading Tusk workspace"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, y: -18 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      onClick={onDone}
    >
      <div className="splash__brand">
        <img src="/logo-256.webp" alt="" width="30" height="30" className="splash__mark" />
        <span className="splash__wordmark">Tusk</span>
      </div>

      <div className="splash__counter-wrap">
        <div className="splash__counter-slot" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={current.count}
              className="splash__counter tabular"
              initial={reduced ? { opacity: 1 } : { y: '100%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { y: '-100%', opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {current.count}
              <span className="splash__percent">%</span>
            </motion.span>
          </AnimatePresence>
        </div>

        <div className="splash__step-slot">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={current.label}
              className={`splash__step ${done ? 'is-done' : ''}`}
              initial={reduced ? { opacity: 1 } : { y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduced ? { opacity: 0 } : { y: -12, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {done ? <Check size={14} aria-hidden="true" /> : <span className="splash__dot" aria-hidden="true" />}
              {current.label}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      <div className="splash__bar" aria-hidden="true">
        <motion.span
          className="splash__bar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: current.count / 100 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </motion.div>
  )
}
