import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import mascot from '../assets/mascot.webp'

export const TOUR_KEY = 'tusk-tour-v1'

const STEPS = [
  {
    selector: '[data-tour="create-project"]',
    title: 'Hi! I am Tusk.',
    text: 'I can show you around. This button makes your first project.',
    action: 'Click “Create project”.',
    bubbleW: 300,
  },
  {
    selector: '[data-tour="sidebar-projects"]',
    title: 'Your projects live here',
    text: 'Open Projects when you want to see all your work in one place.',
    action: 'Click “Projects” in the side bar.',
    bubbleW: 300,
  },
  {
    selector: '[data-tour="sidebar-tasks"]',
    title: 'Tasks keep you moving',
    text: 'This is where you check and update the work you need to do.',
    action: 'Click “Tasks”.',
    bubbleW: 290,
  },
  {
    selector: null,
    title: 'You are ready!',
    text: 'I will stay out of the way now. You can start by making a project and adding a task.',
    action: null,
    bubbleW: 320,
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

function place(rect, bubbleW) {
  const pad = 14
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (!rect) {
    const w = Math.min(bubbleW, vw - 32)
    return {
      top: Math.max(90, vh / 2 - 180),
      left: (vw - w) / 2,
      w,
      side: 'center',
      hole: null,
    }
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
  let side = 'right'
  if (spaceRight > bubbleW + 40 && vh > 320) {
    top = Math.max(80, rect.top - 10)
    left = rect.left + rect.width + 24
    side = 'right'
  } else if (spaceBelow > 260) {
    top = rect.top + rect.height + 24
    left = Math.max(12, Math.min(rect.left - 20, vw - bubbleW - 12))
    side = 'below'
  } else {
    top = Math.max(80, rect.top - 220)
    left = Math.max(12, Math.min(rect.left - 20, vw - bubbleW - 12))
    side = 'above'
  }
  top = Math.max(70, Math.min(top, vh - 280))
  left = Math.max(10, Math.min(left, vw - bubbleW - 10))
  return { top, left, w: bubbleW, side, hole }
}

export function MascotTour({ onFinish, email = '' }) {
  const [stepIndex, setStepIndex] = useState(0)
  const [rect, setRect] = useState(null)
  const step = STEPS[stepIndex]
  const last = stepIndex === STEPS.length - 1

  const measure = useCallback(() => {
    setRect(getRect(step.selector))
  }, [step.selector])

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    const t = setInterval(measure, 350)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
      clearInterval(t)
    }
  }, [measure])

  // Auto-advance when the user clicks the highlighted target.
  useEffect(() => {
    if (!step.selector) return undefined
    const el = document.querySelector(step.selector)
    if (!el) return undefined
    const handler = () => {
      // Let the app handle the click first, then move the tour.
      setTimeout(() => setStepIndex((i) => Math.min(i + 1, STEPS.length - 1)), 250)
    }
    el.addEventListener('click', handler)
    return () => el.removeEventListener('click', handler)
  }, [step.selector, stepIndex])

  const pos = useMemo(() => place(rect, step.bubbleW || 300), [rect, step.bubbleW])
  const targetMissing = step.selector && !rect

  const finish = () => {
    try {
      localStorage.setItem(TOUR_KEY, '1')
      if (email) localStorage.setItem(`${TOUR_KEY}:${email.toLowerCase()}`, '1')
    } catch { /* ignore */ }
    onFinish()
  }

  return (
    <AnimatePresence>
      <motion.div className="tour-layer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        {pos.hole ? <div className="tour-hole" style={pos.hole} aria-hidden="true" /> : <div className="tour-hole" style={{ top: -20, left: -20, width: 1, height: 1, boxShadow: '0 0 0 9999px rgba(8,12,24,0.62)' }} aria-hidden="true" />}
        <motion.div
          className="tour-mascot"
          style={{ top: pos.top, left: pos.left, width: pos.w }}
          key={stepIndex}
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 24 }}
        >
          <img src={mascot} alt="Tusk mascot" className="tour-mascot__img" draggable="false" />
          <div className="tour-mascot__bubble">
            <b>{step.title}</b>
            <p>{step.text}</p>
            {step.action ? <p style={{ marginTop: 6, color: '#5a6780', fontSize: 12.5 }}><b style={{display:'inline', fontSize:12.5}}>Try it:</b> {step.action}</p> : null}
            {targetMissing ? <p style={{ marginTop: 6, color: '#c96a12', fontSize: 12 }}>I cannot see that button now. You can go on.</p> : null}
            <div className="tour-mascot__actions">
              {last ? (
                <button type="button" className="tour-mascot__btn" onClick={finish}>Let’s go</button>
              ) : (
                <>
                  <button type="button" className="tour-mascot__btn" onClick={() => setStepIndex((i) => Math.min(i + 1, STEPS.length - 1))}>
                    {targetMissing ? 'Next' : 'I did it'}
                  </button>
                  <button type="button" className="tour-mascot__btn tour-mascot__btn--ghost" onClick={finish}>Skip tour</button>
                </>
              )}
            </div>
            <div className="tour-mascot__dots" aria-hidden="true">
              {STEPS.map((_, i) => <span key={i} className={i === stepIndex ? 'is-on' : ''} />)}
            </div>
          </div>
          {step.selector && !last ? <p className="tour-mascot__hint">I will move when you click it.</p> : null}
        </motion.div>
        <button type="button" className="tour-skip" onClick={finish}>Skip tour</button>
      </motion.div>
    </AnimatePresence>
  )
}
