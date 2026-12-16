import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

const EASE_OUT = [0.22, 1, 0.36, 1]

export function ThankYouOverlay({ name = '', onDone }) {
  const firstName = String(name || '').trim().split(/\s+/)[0]
  const words = firstName
    ? ['Thank', 'you', 'for', 'your', 'support,', `${firstName}!`]
    : ['Thank', 'you', 'for', 'your', 'support!']
  const [hidingText, setHidingText] = useState(false)

  useEffect(() => {
    const hideTimer = setTimeout(() => setHidingText(true), 1350)
    const doneTimer = setTimeout(() => onDone?.(), 1700)
    const onKey = (event) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        onDone?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(hideTimer)
      clearTimeout(doneTimer)
      window.removeEventListener('keydown', onKey)
    }
  }, [onDone])

  return (
    <motion.div
      className="welcome-cinema"
      role="status"
      aria-live="polite"
      onClick={() => onDone?.()}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT }}
    >
      <motion.div
        className="welcome-cinema__stage"
        animate={hidingText ? { opacity: 0, y: -14, filter: 'blur(12px)' } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.28, ease: EASE_OUT }}
      >
        <motion.p
          className="welcome-cinema__eyebrow"
          initial={{ opacity: 0, y: 6, letterSpacing: '0.24em' }}
          animate={{ opacity: 1, y: 0, letterSpacing: '0.16em' }}
          transition={{ duration: 0.26, ease: EASE_OUT }}
        >
          TUSK COMPLETE UNLOCKED
        </motion.p>

        <h1 className="welcome-cinema__title">
          {words.map((word, idx) => (
            <motion.span
              key={`${word}-${idx}`}
              className={`welcome-cinema__word ${idx === words.length - 1 ? 'is-accent' : ''}`}
              initial={{ opacity: 0, y: 18, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.28, delay: 0.03 + idx * 0.045, ease: EASE_OUT }}
            >
              {word}
            </motion.span>
          ))}
        </h1>

        <motion.p
          className="welcome-cinema__sub"
          initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.26, delay: 0.28, ease: EASE_OUT }}
        >
          Enjoy your full Tusk workspace!
        </motion.p>
      </motion.div>
    </motion.div>
  )
}
