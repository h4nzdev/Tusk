import { motion } from 'framer-motion'

export function SplashScreen({ onDone }) {
  return (
    <motion.div
      className="splash"
      role="status"
      aria-label="Welcome to Tusk"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      onClick={onDone}
    >
      <motion.img
        src="/logo-256.webp"
        alt=""
        width="104"
        height="104"
        className="splash__logo"
        initial={{ opacity: 0, scale: 0.82 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.55, ease: [0.34, 1.4, 0.64, 1] }}
      />
      <motion.p
        className="splash__title"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        Welcome to Tusk
      </motion.p>
      <motion.p
        className="splash__sub"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.28, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      >
        Your projects, tasks and updates — in one place.
      </motion.p>
      <div className="splash__bar" aria-hidden="true">
        <motion.span
          className="splash__bar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.55, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <p className="splash__hint">Tap to continue</p>
    </motion.div>
  )
}
