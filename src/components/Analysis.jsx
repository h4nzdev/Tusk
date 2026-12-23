import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Compass,
  FolderClosed,
  Info,
  X,
} from 'lucide-react'
import { useApp } from '../state/store'
import { useRouter } from '../lib/router'
import { analyzeWorkspace } from '../lib/analysis'
import { Badge, Button, Ring } from './ui'

function InsightIcon({ severity }) {
  if (severity === 'high' || severity === 'medium') return <AlertTriangle size={14} aria-hidden="true" />
  if (severity === 'good') return <CheckCircle2 size={14} aria-hidden="true" />
  return <Info size={14} aria-hidden="true" />
}

function severityTone(severity) {
  if (severity === 'high') return 'red'
  if (severity === 'medium') return 'orange'
  if (severity === 'good') return 'green'
  return 'blue'
}

export function AnalysisPanel({ navigate, onClose, embedded = false }) {
  const { projects, tasks, updates, messages } = useApp()
  const { path, segments, query } = useRouter()

  const report = useMemo(
    () => analyzeWorkspace({ projects, tasks, updates, messages, path, segments, query }),
    [projects, tasks, updates, messages, path, segments, query],
  )

  const go = (to) => {
    if (!to) return
    navigate(to)
    onClose?.()
  }

  return (
    <div className={`analysis-panel ${embedded ? 'analysis-panel--embedded' : ''}`}>
      <div className="analysis-panel__col">
        {/* Live Current-Screen / Mode Context */}
        <section className={`analysis-context analysis-context--${report.context.tone}`}>
          <div className="analysis-context__top">
            <span className="analysis-context__eyebrow">
              <Compass size={13} aria-hidden="true" /> Right now
            </span>
            <Badge tone={report.context.tone} dot>{report.context.modeLabel}</Badge>
          </div>
          <p className="analysis-context__headline">{report.context.headline}</p>
          <p className="analysis-context__tip">{report.context.suggestion}</p>
          {report.context.action ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => go(report.context.action.to)}
              style={{ alignSelf: 'flex-start', marginTop: 4 }}
            >
              {report.context.action.label} <ArrowRight size={13} aria-hidden="true" />
            </Button>
          ) : null}
        </section>

        {/* Health Score + Accurate Counters */}
        <section className="analysis-health">
          <Ring value={report.healthScore} size={68} stroke={6} tone={report.healthTone === 'green' ? 'teal' : report.healthTone === 'orange' ? 'orange' : 'blue'}>
            <span className="analysis-health__score tabular">{report.healthScore}</span>
          </Ring>
          <div className="analysis-health__meta">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 className="analysis-section-title" style={{ margin: 0 }}>Workspace Health</h3>
              <Badge tone={report.healthTone}>{report.healthLabel}</Badge>
            </div>
            <div className="analysis-kpis">
              <span><b>{report.stats.openTasks}</b> open</span>
              <span className={report.stats.overdueCount > 0 ? 'is-warn' : ''}>
                <b>{report.stats.overdueCount}</b> overdue
              </span>
              <span><b>{report.stats.draftUpdates}</b> drafts</span>
              <span className={report.stats.staleProjectsCount > 0 ? 'is-warn' : ''}>
                <b>{report.stats.staleProjectsCount}</b> quiet
              </span>
            </div>
          </div>
        </section>

        {/* Per-Project Update Freshness */}
        {report.projectBreakdown.length > 0 ? (
          <section className="analysis-section">
            <div className="analysis-section__head">
              <h3 className="analysis-section-title">Project Freshness</h3>
              <span className="muted" style={{ fontSize: 12 }}>
                <Clock3 size={11} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                Live timestamps
              </span>
            </div>
            <ul className="analysis-projects">
              {report.projectBreakdown.map((proj) => (
                <li key={proj.id}>
                  <button
                    type="button"
                    className="analysis-proj-row"
                    onClick={() => go(`/projects/${proj.id}`)}
                  >
                    <span className="analysis-proj-row__icon">
                      <FolderClosed size={14} aria-hidden="true" />
                    </span>
                    <span className="analysis-proj-row__body">
                      <span className="analysis-proj-row__name">{proj.name}</span>
                      <span className="analysis-proj-row__meta">
                        {proj.progress}% done · {proj.openTasks} open{proj.overdueTasks ? ` · ${proj.overdueTasks} overdue` : ''}
                      </span>
                    </span>
                    <Badge tone={proj.tone}>{proj.lastUpdateLabel}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <div className="analysis-panel__col">
        {/* Prioritized Insights */}
        <section className="analysis-section">
          <div className="analysis-section__head">
            <h3 className="analysis-section-title">Live Findings</h3>
            <span className="muted" style={{ fontSize: 12 }}>
              {report.insights.length} item{report.insights.length === 1 ? '' : 's'}
            </span>
          </div>
          <ul className="analysis-insights">
            {report.insights.map((item) => {
              const tone = severityTone(item.severity)
              return (
                <li className={`analysis-insight analysis-insight--${tone}`} key={item.id}>
                  <span className={`analysis-insight__icon analysis-insight__icon--${tone}`}>
                    <InsightIcon severity={item.severity} />
                  </span>
                  <div className="analysis-insight__body">
                    <div className="analysis-insight__top">
                      <span className="analysis-insight__title">{item.title}</span>
                      <Badge tone={tone}>{item.category}</Badge>
                    </div>
                    <p className="analysis-insight__msg">{item.message}</p>
                    {item.actionTo ? (
                      <button
                        type="button"
                        className="link-btn analysis-insight__cta"
                        onClick={() => go(item.actionTo)}
                      >
                        {item.actionLabel} <ArrowRight size={12} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}

export function AnalysisTrigger({ navigate }) {
  const { projects, tasks, updates, messages } = useApp()
  const { path, segments, query } = useRouter()
  const [open, setOpen] = useState(false)

  const summary = useMemo(
    () => analyzeWorkspace({ projects, tasks, updates, messages, path, segments, query }),
    [projects, tasks, updates, messages, path, segments, query],
  )

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        className={`topbar-analysis ${summary.alertCount > 0 ? 'has-alerts' : 'is-healthy'} ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        title={`${summary.context.modeLabel} — ${summary.context.headline}`}
        aria-label={`Open live workspace analysis (${summary.alertCount} alerts)`}
      >
        <Activity size={14} aria-hidden="true" />
        <span className="topbar-analysis__label">Analysis</span>
        <span className="topbar-analysis__pill tabular">
          {summary.alertCount > 0 ? `${summary.alertCount} alert${summary.alertCount === 1 ? '' : 's'}` : `${summary.healthScore}%`}
        </span>
      </button>

      {createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div
              className="analysis-layer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
            >
              <div className="analysis-scrim" onClick={() => setOpen(false)} aria-hidden="true" />
              <motion.aside
                className="analysis-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Live Workspace Analysis"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              >
                <header className="analysis-drawer__head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span className="analysis-drawer__icon" aria-hidden="true">
                      <Activity size={16} />
                    </span>
                    <div>
                      <h2 className="analysis-drawer__title">Live Analysis</h2>
                      <p className="analysis-drawer__sub">Built-in accurate workspace &amp; mode summary</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setOpen(false)}
                    aria-label="Close analysis"
                  >
                    <X size={17} />
                  </button>
                </header>
                <div className="analysis-drawer__scroll">
                  <AnalysisPanel navigate={navigate} onClose={() => setOpen(false)} />
                </div>
              </motion.aside>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
