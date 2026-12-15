import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, X } from 'lucide-react'

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={`btn btn--${variant} btn--${size} ${className}`}
      {...props}
    >
      {Icon ? <Icon size={size === 'sm' ? 14 : 16} strokeWidth={2.2} aria-hidden="true" /> : null}
      {children}
    </button>
  )
}

export function IconButton({ label, icon: Icon, className = '', ...props }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...props}>
      <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
    </button>
  )
}

export function Badge({ tone = 'gray', children, dot = false, className = '' }) {
  return (
    <span className={`badge badge--${tone} ${className}`}>
      {dot ? <span className="badge__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}

export function Avatar({ person, size = 26, title }) {
  return (
    <span
      className={`avatar avatar--${person?.tone ?? 'gray'}`}
      style={{ '--avatar-size': `${size}px`, fontSize: `${Math.round(size * 0.4)}px` }}
      title={title ?? person?.name}
      aria-label={person?.name}
    >
      {person?.initials ?? '—'}
    </span>
  )
}

export function Progress({ value, tone = 'blue', label, size = 'md' }) {
  return (
    <div
      className={`progress progress--${size} progress--${tone}`}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? 'Progress'}
    >
      <motion.div
        className="progress__fill"
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(2, Math.min(100, value))}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 22, delay: 0.05 }}
      />
    </div>
  )
}

export function Ring({ value, size = 74, stroke = 7, children, tone = 'blue' }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  return (
    <div className={`ring ring--${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring__track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
        <motion.circle
          className="ring__fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference - (circumference * value) / 100 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.12 }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ring__content">{children}</span>
    </div>
  )
}

export function Segmented({ options, value, onChange, label, className = '' }) {
  return (
    <div className={`segmented ${className}`} role="group" aria-label={label}>
      {options.map((option) => {
        const optionValue = typeof option === 'string' ? option : option.value
        const optionLabel = typeof option === 'string' ? option : option.label
        const active = value === optionValue
        return (
          <button
            key={optionValue}
            type="button"
            className={`segmented__item ${active ? 'is-active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange(optionValue)}
          >
            {active ? (
              <motion.span
                layoutId={`segmented-${label ?? 'default'}`}
                className="segmented__thumb"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="segmented__label">{optionLabel}</span>
          </button>
        )
      })}
    </div>
  )
}

export function Switch({ checked, onChange, label, description, disabled = false }) {
  return (
    <label className={`switch-row ${disabled ? 'is-disabled' : ''}`}>
      <span className="switch-row__text">
        <span className="switch-row__label">{label}</span>
        {description ? <span className="switch-row__desc">{description}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`switch ${checked ? 'is-on' : ''}`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <motion.span
          className="switch__thumb"
          layout
          transition={{ type: 'spring', stiffness: 600, damping: 32 }}
        />
      </button>
    </label>
  )
}

export function Field({ label, hint, children, htmlFor, required = false }) {
  return (
    <label className="field" htmlFor={htmlFor}>
      <span className="field__label">
        {label}
        {required ? <span className="field__required" aria-hidden="true"> *</span> : null}
      </span>
      {children}
      {hint ? <span className="field__hint">{hint}</span> : null}
    </label>
  )
}

export function Select({ value, onChange, options, id, ...props }) {
  return (
    <span className="select">
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} {...props}>
        {options.map((option) => {
          const optionValue = typeof option === 'string' ? option : option.value
          const optionLabel = typeof option === 'string' ? option : option.label
          return (
            <option key={optionValue} value={optionValue}>
              {optionLabel}
            </option>
          )
        })}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </span>
  )
}

export function EmptyState({ icon: Icon, title, description, action, compact = false }) {
  return (
    <div className={`empty ${compact ? 'empty--compact' : ''}`}>
      {Icon ? (
        <span className="empty__icon">
          <Icon size={22} strokeWidth={1.7} aria-hidden="true" />
        </span>
      ) : null}
      <div>
        <p className="empty__title">{title}</p>
        {description ? <p className="empty__desc">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="modal-layer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div className="modal-scrim" onClick={onClose} aria-hidden="true" />
          <motion.div
            className={`modal modal--${size}`}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className="modal__grabber" aria-hidden="true" />
            <header className="modal__header">
              <div>
                <h2 className="modal__title">{title}</h2>
                {description ? <p className="modal__desc">{description}</p> : null}
              </div>
              <IconButton label="Close dialog" icon={X} onClick={onClose} />
            </header>
            <div className="modal__body">{children}</div>
            {footer ? <footer className="modal__footer">{footer}</footer> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

export function ToastStack({ toasts, onDismiss }) {
  return createPortal(
    <div className="toast-stack" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            className={`toast toast--${toast.tone}`}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            layout
          >
            <span className="toast__dot" aria-hidden="true">
              <Check size={12} strokeWidth={3} />
            </span>
            <span className="toast__body">
              <span className="toast__message">{toast.message}</span>
              {toast.detail ? <span className="toast__detail">{toast.detail}</span> : null}
            </span>
            <button type="button" className="toast__close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss">
              <X size={14} aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  )
}

export function SectionHeader({ title, description, action }) {
  return (
    <div className="section-header">
      <div>
        <h2 className="section-header__title">{title}</h2>
        {description ? <p className="section-header__desc">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function DemoTag({ children = 'Sample data' }) {
  return <span className="demo-tag">{children}</span>
}
