import { useEffect, useState } from 'react'
import { Check, CircleAlert, Copy, ExternalLink, ListChecks, RefreshCw, Settings } from 'lucide-react'
import { useRouter } from '../lib/router'

const AI_ERROR_PATTERN =
  /blocked at the project|enable this model|console\.groq\.com|groq|openai\/|api.?key|rate.?limit|daily.*limit|quota|too many requests|429|401|unauthorized|model\s+[`'"a-z0-9/_-]+/i

export function parseAiIssue(message, forceAi = false) {
  const raw = String(message || '').trim()
  if (!raw) return null
  if (!forceAi && !AI_ERROR_PATTERN.test(raw)) return null

  const urlMatch = raw.match(/https?:\/\/[^\s"'<>)]+/i)
  const url = urlMatch ? urlMatch[0].replace(/[.,;]+$/, '') : ''
  const modelMatch =
    raw.match(/model\s+[`'"]([^`'"]+)[`'"]/i) ||
    raw.match(/[`'"]((?:openai|llama|mixtral|gemma|qwen|deepseek)[^`'"]+)[`'"]/i)
  const model = modelMatch ? modelMatch[1] : ''

  if (/blocked at the project|model.*blocked|model.*not allowed|enable this model/i.test(raw)) {
    const limitsUrl = url || 'https://console.groq.com/settings/project/limits'
    return {
      kind: 'blocked-model',
      title: 'Model blocked in Groq project',
      summary: `Your Groq project currently blocks ${model ? `“${model}”` : 'this AI model'}. Enable it in Groq Console, or switch to Tusk’s default AI in Settings.`,
      model,
      url: limitsUrl,
      raw,
      steps: [
        {
          title: 'Open Groq project limits',
          detail: 'Sign in as a project admin to view your allowed models.',
          href: limitsUrl,
          hrefLabel: 'Open Groq limits',
        },
        {
          title: `Enable ${model || 'the required model'}`,
          detail: `Find ${model || 'this model'} in the project model limits list and turn access on.`,
        },
        {
          title: 'Return here and retry',
          detail: 'Click Retry below, or remove your BYOK key in Settings → AI & GitHub to use Tusk’s default AI.',
        },
      ],
    }
  }

  if (/invalid.*api.?key|api.?key.*invalid|unauthorized|401|authentication/i.test(raw)) {
    return {
      kind: 'invalid-key',
      title: 'Groq API key rejected',
      summary: 'Your saved Groq API key was rejected or expired. Update or remove it in Settings to restore AI.',
      model,
      url: url || 'https://console.groq.com/keys',
      raw,
      steps: [
        {
          title: 'Check your key in Groq Console',
          detail: 'Confirm the API key is active or generate a new one.',
          href: url || 'https://console.groq.com/keys',
          hrefLabel: 'Open Groq keys',
        },
        {
          title: 'Update key in Tusk Settings',
          detail: 'Open Settings → AI & GitHub and save the new gsk_ key (or remove it to use daily free requests).',
        },
        {
          title: 'Retry the AI request',
          detail: 'Come back here and click Retry.',
        },
      ],
    }
  }

  if (/rate.?limit|daily.*limit|quota|too many requests|429/i.test(raw)) {
    return {
      kind: 'rate-limit',
      title: 'AI request limit reached',
      summary: 'You hit the current AI request limit. Wait a moment or connect your own Groq key for unlimited usage.',
      model,
      url,
      raw,
      steps: [
        {
          title: 'Wait for the cooldown',
          detail: 'Short provider rate limits usually clear within 30–60 seconds.',
        },
        {
          title: 'Use your own Groq key (optional)',
          detail: 'Open Settings → AI & GitHub to add a BYOK Groq key for unlimited requests.',
        },
        {
          title: 'Retry generation',
          detail: 'Click Retry once the limit resets or your key is saved.',
        },
      ],
    }
  }

  return {
    kind: 'provider',
    title: 'AI request couldn’t finish',
    summary: 'The AI provider returned an error before drafting completed.',
    model,
    url,
    raw,
    steps: [
      {
        title: 'Check the provider message',
        detail: url
          ? 'Open the provider link below or check Error details to see what needs attention.'
          : 'Switch to Error details to inspect the exact provider response.',
        href: url || undefined,
        hrefLabel: url ? 'Open provider link' : undefined,
      },
      {
        title: 'Verify AI & GitHub settings',
        detail: 'Confirm your Groq API key is valid in Settings → AI & GitHub.',
      },
      {
        title: 'Retry generation',
        detail: 'Come back and click Retry.',
      },
    ],
  }
}

export function AiIssueCard({ error, forceAi = false, onRetry, onBeforeNavigate }) {
  const { navigate } = useRouter()
  const issue = parseAiIssue(error, forceAi)
  const [tab, setTab] = useState('guide')
  const [done, setDone] = useState({})
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setDone({})
    setTab('guide')
    setCopied(false)
  }, [error])

  if (!error) return null
  if (!issue) {
    return <p className="form__error" role="alert">{error}</p>
  }

  const totalSteps = issue.steps.length
  const completedCount = issue.steps.reduce((acc, _, i) => acc + (done[i] ? 1 : 0), 0)
  const percent = Math.round((completedCount / totalSteps) * 100)
  const allDone = completedCount === totalSteps

  const toggleStep = (index) => {
    setDone((cur) => ({ ...cur, [index]: !cur[index] }))
  }

  const openAiSettings = () => {
    onBeforeNavigate?.()
    navigate('/settings?tab=ai')
  }

  const copyRaw = () => {
    navigator.clipboard?.writeText(issue.raw)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className={`ai-issue ${allDone ? 'is-ready' : ''}`} role="alert">
      <div className="ai-issue__head">
        <span className="ai-issue__icon" aria-hidden="true">
          <CircleAlert size={16} />
        </span>
        <div className="ai-issue__head-text">
          <p className="ai-issue__title">{issue.title}</p>
          <p className="ai-issue__summary">{issue.summary}</p>
        </div>
      </div>

      <div className="ai-issue__progress" aria-label={`Fix progress: ${completedCount} of ${totalSteps} steps completed`}>
        <div className="ai-issue__progress-meta">
          <span>{allDone ? 'All steps checked — ready to retry' : `Fix progress · ${completedCount} of ${totalSteps} steps`}</span>
          <span>{percent}%</span>
        </div>
        <div className="ai-issue__bar" aria-hidden="true">
          <span className="ai-issue__bar-fill" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <div className="ai-issue__tabs" role="tablist" aria-label="Issue details">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'guide'}
          className={`ai-issue__tab ${tab === 'guide' ? 'is-active' : ''}`}
          onClick={() => setTab('guide')}
        >
          <ListChecks size={13} aria-hidden="true" />
          Step-by-step guide
          <span className="ai-issue__tab-count">{completedCount}/{totalSteps}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'info'}
          className={`ai-issue__tab ${tab === 'info' ? 'is-active' : ''}`}
          onClick={() => setTab('info')}
        >
          <CircleAlert size={13} aria-hidden="true" />
          Error info
        </button>
      </div>

      {tab === 'guide' ? (
        <ol className="ai-issue__steps">
          {issue.steps.map((step, i) => {
            const checked = Boolean(done[i])
            return (
              <li key={step.title} className={`ai-issue__step ${checked ? 'is-done' : ''}`}>
                <button
                  type="button"
                  className="ai-issue__check"
                  onClick={() => toggleStep(i)}
                  aria-pressed={checked}
                  aria-label={`Mark step ${i + 1} (${step.title}) as ${checked ? 'incomplete' : 'done'}`}
                >
                  {checked ? <Check size={12} aria-hidden="true" /> : i + 1}
                </button>
                <div className="ai-issue__step-body">
                  <p className="ai-issue__step-title">{step.title}</p>
                  <p className="ai-issue__step-detail">{step.detail}</p>
                  {step.href ? (
                    <a
                      className="ai-issue__link"
                      href={step.href}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setDone((cur) => ({ ...cur, [i]: true }))}
                    >
                      {step.hrefLabel || 'Open link'}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="ai-issue__info">
          {issue.model ? (
            <div className="ai-issue__meta-row">
              <span className="ai-issue__meta-label">Model</span>
              <code className="ai-issue__code">{issue.model}</code>
            </div>
          ) : null}
          <div className="ai-issue__raw-wrap">
            <p className="ai-issue__raw">{issue.raw}</p>
            <button type="button" className="ai-issue__copy" onClick={copyRaw}>
              <Copy size={12} aria-hidden="true" />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      <div className="ai-issue__actions">
        {onRetry ? (
          <button type="button" className="ai-issue__btn ai-issue__btn--primary" onClick={onRetry}>
            <RefreshCw size={12} aria-hidden="true" />
            Retry
          </button>
        ) : null}
        <button type="button" className="ai-issue__btn" onClick={openAiSettings}>
          <Settings size={12} aria-hidden="true" />
          AI Settings
        </button>
      </div>
    </div>
  )
}
