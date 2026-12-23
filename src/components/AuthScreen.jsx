import { useState } from 'react'
import { motion } from 'framer-motion'
import { useApp } from '../state/store'
import { Brand } from './Sidebar'
import { Button, Modal } from './ui'

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  )
}

const LEGAL_DOCS = {
  terms: {
    title: 'Terms of Service',
    description: 'Effective December 2026 · Tusk Workspace',
    highlight:
      'Important: Tusk includes 5 free AI requests/day on our shared Groq key. You can add your own free Groq API key (encrypted at rest with AES-256-GCM) and an optional 4–6 digit Login PIN (protected with one-way salted bcrypt hashing). When you link a GitHub repo and use AI features, Tusk performs read-only analysis — Tusk never edits or pushes to your code.',
    sections: [
      {
        heading: '1. Using Tusk & Login Passcode (PIN)',
        body: 'Tusk provides project, milestone, task, client-update, and AI assistant tools for developers and small teams. Optional 4–6 digit login passcodes (PINs) are stored exclusively as one-way salted bcrypt hashes in MongoDB — never in plaintext — and can be updated or removed anytime in Settings.',
      },
      {
        heading: '2. Plans, One-Time Payment & AI Limits',
        body: 'The Free plan includes 1 project and 5 built-in AI requests/day. Tusk Complete (₱99 one-time via Xendit) unlocks unlimited projects, live client sharing, GitHub OAuth sync, and updates with zero monthly subscription. Built-in AI stays capped at 5 requests/day to keep the one-time price sustainable — add your own free Groq API key in Settings anytime for unlimited AI.',
      },
      {
        heading: '3. Read-Only Codebase & Repository Access',
        body: 'When you connect GitHub and invoke AI repo analysis or AI chat, you authorize Tusk to read your linked repository metadata, file paths, README/Markdown docs, package.json, and small excerpts (up to 3 relevant source files) to generate milestones, summaries, and answers. Tusk never modifies files or commits to your repositories.',
      },
      {
        heading: '4. Acceptable Use & Availability',
        body: 'Do not abuse AI endpoints, attempt unauthorized access to other users’ workspaces, or share unlawful content via public client links. Tusk is provided "as is", and third-party services (Google, GitHub, Groq, Xendit) follow their own terms.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    description: 'Effective December 2026 · How Tusk handles your data',
    highlight:
      'Important: Your GitHub OAuth token and optional Groq API key (BYOK) are encrypted at rest in MongoDB with AES-256-GCM, and your optional 4–6 digit Login PIN is stored as a one-way salted bcrypt hash. None of these secrets are ever stored in plaintext or exposed to the browser.',
    sections: [
      {
        heading: '1. Account, Passcode (PIN) & Workspace Data',
        body: 'When you sign in with Google, we store your name, @username, email address, Google ID, and profile avatar. If you enable a 4–6 digit login passcode (PIN), it is hashed with salted bcrypt in MongoDB (one-way encryption, never reversible or returned to the client). We also store the projects, milestones, tasks, updates, and messages you create.',
      },
      {
        heading: '2. GitHub Code Reading & Encryption',
        body: 'If you connect GitHub, your OAuth token is encrypted at rest (AES-256-GCM) and used strictly for read-only access to repos you link (commits, PRs, issues, README/docs, and targeted code snippets for AI). We do not store full source code files in our database — only a brief project summary if you run repo analysis.',
      },
      {
        heading: '3. AI Processing (Groq) & Your Own API Key (BYOK)',
        body: 'AI features send your prompt plus relevant workspace/repo context to Groq. Built-in AI is limited to 5 requests/day. If you supply your own Groq API key in Settings for unlimited AI, it is encrypted at rest (AES-256-GCM), used solely for your requests, and can be removed in 1 click.',
      },
      {
        heading: '4. Payments & Your Control',
        body: 'Payments are processed by Xendit — Tusk never sees or stores your card or e-wallet credentials. Shared client links are off by default, and you can disconnect GitHub, remove your Groq key, or delete projects at any time.',
      },
    ],
  },
}

export function AuthScreen() {
  const { socialLogin } = useApp()
  const [error, setError] = useState('')
  const [googleBusy, setGoogleBusy] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [readDocs, setReadDocs] = useState({ terms: false, privacy: false })
  const [legalDoc, setLegalDoc] = useState(null)
  const hasReadBoth = readDocs.terms && readDocs.privacy

  const acknowledgeDoc = (docKey, openNext = null) => {
    setReadDocs((prev) => ({ ...prev, [docKey]: true }))
    setLegalDoc(openNext)
    setError('')
  }

  const handleSocial = async (provider) => {
    if (googleBusy || !agreed) return
    setError('')
    setGoogleBusy(true)
    const result = await socialLogin(provider)
    if (result?.redirecting) return
    if (result?.error) setError(result.error)
    setGoogleBusy(false)
  }

  const activeDoc = legalDoc ? LEGAL_DOCS[legalDoc] : null

  return (
    <div className="auth-shell">
      <motion.main
        className="auth-wrap"
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 240, damping: 28 }}
      >
        <div className="auth-wrap__brand">
          <Brand />
        </div>
        <h1 className="auth-wrap__title">Sign in to start</h1>
        <p className="auth-wrap__desc">
          Sign in with your Google account. Your projects, tasks and updates are saved to your Tusk workspace.
        </p>

        <div className="auth-oauth">
          <motion.button
            type="button"
            className="auth-social auth-social--google"
            onClick={() => handleSocial('google')}
            disabled={googleBusy || !agreed}
            style={!agreed ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
            whileTap={agreed ? { scale: 0.98 } : undefined}
          >
            <GoogleLogo />
            <span className="auth-social__text">
              <span className="auth-social__main">
                <b>{googleBusy ? 'Complete sign-in in Google window…' : 'Continue with Google'}</b>
              </span>
              <span className="auth-social__sub">
                {agreed
                  ? 'Use your Gmail account to sign in or get started'
                  : hasReadBoth
                    ? 'Check the box below to enable sign in'
                    : 'Read Terms of Service & Privacy Policy below to enable sign in'}
              </span>
            </span>
          </motion.button>
          {error ? (
            <p className="form__error" role="alert" style={{ marginTop: 10 }}>
              {error}
            </p>
          ) : null}
        </div>

        <label
          className="auth-terms"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            textAlign: 'left',
            cursor: hasReadBoth ? 'pointer' : 'not-allowed',
            marginTop: 12,
          }}
        >
          <input
            type="checkbox"
            checked={agreed}
            disabled={!hasReadBoth}
            onChange={(e) => {
              setAgreed(e.target.checked)
              if (e.target.checked) setError('')
            }}
            style={{ marginTop: 3 }}
          />
          <span>
            I have read and agree to the{' '}
            <button type="button" className="link-btn" onClick={() => setLegalDoc('terms')}>
              Terms of Service{readDocs.terms ? ' ✓' : ''}
            </button>{' '}
            and{' '}
            <button type="button" className="link-btn" onClick={() => setLegalDoc('privacy')}>
              Privacy Policy{readDocs.privacy ? ' ✓' : ''}
            </button>
            , including AES-256-GCM encryption for API keys, bcrypt hashing for login PINs, and read-only GitHub AI analysis.
            {!hasReadBoth ? (
              <span style={{ display: 'block', marginTop: 4, fontSize: 11.5, color: 'var(--blue)' }}>
                Please open and read both documents above to unlock the agreement checkbox.
              </span>
            ) : null}
          </span>
        </label>
      </motion.main>

      <Modal
        open={Boolean(activeDoc)}
        onClose={() => setLegalDoc(null)}
        title={activeDoc?.title ?? ''}
        description={activeDoc?.description ?? ''}
        footer={
          legalDoc ? (
            <>
              <span className="modal__footer-spacer" />
              {legalDoc === 'terms' && !readDocs.privacy ? (
                <Button variant="primary" onClick={() => acknowledgeDoc('terms', 'privacy')}>
                  I read Terms · Next: Privacy Policy
                </Button>
              ) : legalDoc === 'privacy' && !readDocs.terms ? (
                <Button variant="primary" onClick={() => acknowledgeDoc('privacy', 'terms')}>
                  I read Privacy · Next: Terms of Service
                </Button>
              ) : (
                <Button variant="primary" onClick={() => acknowledgeDoc(legalDoc, null)}>
                  I have read this
                </Button>
              )}
            </>
          ) : null
        }
      >
        {activeDoc ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {activeDoc.highlight ? (
              <div
                style={{
                  padding: '11px 13px',
                  borderRadius: 12,
                  border: '1px solid rgba(37, 99, 235, 0.25)',
                  background: 'var(--blue-soft)',
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  color: 'var(--text-primary)',
                }}
              >
                {activeDoc.highlight}
              </div>
            ) : null}
            {activeDoc.sections.map((section) => (
              <div key={section.heading} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <h3 style={{ fontSize: 13.5, fontWeight: 650, margin: 0 }}>{section.heading}</h3>
                <p className="modal__text" style={{ margin: 0 }}>{section.body}</p>
              </div>
            ))}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
