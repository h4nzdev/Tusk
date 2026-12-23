import { useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { getGlobalLoadingSnapshot, subscribeGlobalLoading } from '../services/api'

export function GlobalLoading() {
  const pending = useSyncExternalStore(subscribeGlobalLoading, getGlobalLoadingSnapshot, getGlobalLoadingSnapshot)
  const active = pending.length > 0
  const label = active ? pending[pending.length - 1].label : ''

  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          className="global-loading"
          role="status"
          aria-live="polite"
          aria-busy="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <div className="global-loading__bar" aria-hidden="true">
            <span className="global-loading__bar-fill" />
          </div>
          <motion.div
            className="global-loading__pill"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.16 }}
          >
            <Loader2 size={14} className="global-loading__spin" aria-hidden="true" />
            <span>{label}</span>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
