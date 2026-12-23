import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Delete, X } from 'lucide-react'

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

export function Badge({ tone = 'gray', children, dot = false, className = '', ...props }) {
  return (
    <span className={`badge badge--${tone} ${className}`} {...props}>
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
            {children ? <div className="modal__body">{children}</div> : null}
            {footer ? <footer className="modal__footer">{footer}</footer> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'ghost-danger',
  confirmIcon,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <span className="modal__footer-spacer" />
          <Button variant="secondary" onClick={onClose}>{cancelLabel}</Button>
          <Button variant={confirmVariant} icon={confirmIcon} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    />
  )
}

export function TabBar({ tabs, value, onChange, label, layoutId = 'tab-pill' }) {
  return (
    <div className="project-tabs" role="tablist" aria-label={label}>
      {tabs.map((item) => {
        const active = value === item.id
        const Icon = item.icon
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`project-tab ${active ? 'is-active' : ''}`}
            onClick={() => onChange(item.id)}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                className="project-tab__bg"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            ) : null}
            <span className="project-tab__label">
              {Icon ? <Icon size={14} strokeWidth={2} aria-hidden="true" /> : null}
              {item.label}
              {item.count != null ? <span className="project-tab__count">{item.count}</span> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function PinPad({
  value = '',
  onChange,
  onSubmit,
  maxLength = 6,
  disabled = false,
  error = '',
  hint = '',
  label = 'Enter passcode',
}) {
  const digits = String(value || '').replace(/\D/g, '').slice(0, maxLength)

  useEffect(() => {
    if (disabled) return undefined
    const onKeyDown = (event) => {
      const tag = event.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        if (digits.length < maxLength) onChange?.(`${digits}${event.key}`)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        if (digits.length > 0) onChange?.(digits.slice(0, -1))
      } else if (event.key === 'Enter' && digits.length >= 4) {
        event.preventDefault()
        onSubmit?.()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [digits, maxLength, disabled, onChange, onSubmit])

  const press = (num) => {
    if (disabled || digits.length >= maxLength) return
    onChange?.(`${digits}${num}`)
  }

  const backspace = () => {
    if (disabled || digits.length === 0) return
    onChange?.(digits.slice(0, -1))
  }

  const clear = () => {
    if (disabled || digits.length === 0) return
    onChange?.('')
  }

  return (
    <div className="pinpad" aria-label={label}>
      <div className={`pinpad__dots ${error ? 'is-error' : ''}`} role="status" aria-label={`${digits.length} of ${maxLength} digits entered`}>
        {Array.from({ length: maxLength }).map((_, idx) => {
          const filled = idx < digits.length
          const isNext = idx === digits.length
          return (
            <span
              key={idx}
              className={`pinpad__dot ${filled ? 'is-filled' : ''} ${isNext ? 'is-next' : ''}`}
              aria-hidden="true"
            />
          )
        })}
      </div>

      {error ? (
        <p className="field__error pinpad__msg" role="alert">{error}</p>
      ) : hint ? (
        <p className="field__hint pinpad__msg">{hint}</p>
      ) : null}

      <div className="pinpad__keys" role="group" aria-label="Numeric keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
          <button
            key={num}
            type="button"
            className="pinpad__key"
            disabled={disabled || digits.length >= maxLength}
            onClick={() => press(num)}
          >
            {num}
          </button>
        ))}
        <button
          type="button"
          className="pinpad__key pinpad__key--fn"
          disabled={disabled || digits.length === 0}
          onClick={clear}
          aria-label="Clear passcode"
        >
          Clear
        </button>
        <button
          type="button"
          className="pinpad__key"
          disabled={disabled || digits.length >= maxLength}
          onClick={() => press('0')}
        >
          0
        </button>
        <button
          type="button"
          className="pinpad__key pinpad__key--fn"
          disabled={disabled || digits.length === 0}
          onClick={backspace}
          aria-label="Delete last digit"
        >
          <Delete size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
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

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function parseIsoDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toIsoDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function buildMonthGrid(year, month) {
  const first = new Date(year, month, 1)
  const startOffset = first.getDay()
  const days = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(year, month, 1 - startOffset + i)
    days.push({ date: d, iso: toIsoDate(d), outside: d.getMonth() !== month })
  }
  return days
}

export function DatePicker({ id, value = '', onChange, placeholder = 'Pick a date' }) {
  const selected = parseIsoDate(value)
  const [todayIso] = useState(() => toIsoDate(new Date()))
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => {
    const base = selected || new Date()
    return { year: base.getFullYear(), month: base.getMonth() }
  })
  const [coords, setCoords] = useState({ top: 0, left: 0 })
  const triggerRef = useRef(null)
  const popoverRef = useRef(null)

  const openPicker = () => {
    if (!open) {
      const base = parseIsoDate(value) || new Date()
      setView({ year: base.getFullYear(), month: base.getMonth() })
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) {
        const popW = 280
        const popH = 326
        const spaceBelow = window.innerHeight - rect.bottom
        const top = spaceBelow >= popH + 10 ? rect.bottom + 6 : Math.max(8, rect.top - popH - 6)
        const left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8))
        setCoords({ top, left })
      }
    }
    setOpen((prev) => !prev)
  }

  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (
        triggerRef.current?.contains(event.target) ||
        popoverRef.current?.contains(event.target)
      ) return
      setOpen(false)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const shiftMonth = (delta) => {
    setView(({ year, month }) => {
      const next = new Date(year, month + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() }
    })
  }

  const label = selected
    ? selected.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : placeholder

  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  const days = buildMonthGrid(view.year, view.month)

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`datepicker-trigger ${selected ? '' : 'is-empty'}`}
        onClick={openPicker}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Calendar size={15} aria-hidden="true" className="datepicker-trigger__icon" />
        <span className="datepicker-trigger__text">{label}</span>
      </button>
      {createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div
              ref={popoverRef}
              className="datepicker-pop"
              role="dialog"
              aria-label="Choose a date"
              style={{ top: coords.top, left: coords.left }}
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.14 }}
            >
              <div className="datepicker-pop__head">
                <button
                  type="button"
                  className="datepicker-pop__nav"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                <span className="datepicker-pop__month">{monthLabel}</span>
                <button
                  type="button"
                  className="datepicker-pop__nav"
                  onClick={() => shiftMonth(1)}
                  aria-label="Next month"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>

              <div className="datepicker-pop__weekdays" aria-hidden="true">
                {WEEKDAYS.map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>

              <div className="datepicker-pop__grid" role="grid">
                {days.map((item) => {
                  const isSelected = item.iso === value
                  const isToday = item.iso === todayIso
                  return (
                    <button
                      key={item.iso}
                      type="button"
                      className={`datepicker-pop__day ${item.outside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => {
                        onChange(item.iso)
                        setOpen(false)
                      }}
                      aria-pressed={isSelected}
                    >
                      {item.date.getDate()}
                    </button>
                  )
                })}
              </div>

              <div className="datepicker-pop__foot">
                <button
                  type="button"
                  className="datepicker-pop__foot-btn"
                  onClick={() => {
                    onChange(todayIso)
                    setOpen(false)
                  }}
                >
                  Today
                </button>
                {value ? (
                  <button
                    type="button"
                    className="datepicker-pop__foot-btn"
                    onClick={() => {
                      onChange('')
                      setOpen(false)
                    }}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
