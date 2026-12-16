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
    sections: [
      {
        heading: '1. Using Tusk',
        body: 'Tusk provides project, milestone, task, client-update, and AI assistant tools for developers and small teams. You are responsible for the content you create and share through your workspace and client links.',
      },
      {
        heading: '2. Plans & One-Time Payment',
        body: 'The Free plan includes 1 project and daily AI limits. Tusk Complete is a one-time payment processed securely through Xendit that unlocks unlimited projects, live client sharing, GitHub OAuth sync, and higher daily AI limits. Daily AI limits apply to keep the service reliable for everyone.',
      },
      {
        heading: '3. Acceptable Use',
        body: 'Do not abuse AI endpoints, attempt unauthorized access to other users’ workspaces, or share unlawful content via public client links. Accounts that violate these terms may be suspended.',
      },
      {
        heading: '4. Availability',
        body: 'Tusk is provided "as is". Third-party integrations (Google Sign-In, GitHub API, Groq AI, and Xendit) are subject to their respective uptime and terms.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    description: 'Effective December 2026 · How Tusk handles your data',
    sections: [
      {
        heading: '1. What We Collect',
        body: 'When you sign in with Google, we store your name, email address, Google ID, and profile avatar. We also store the projects, milestones, tasks, updates, and messages you create in MongoDB.',
      },
      {
        heading: '2. GitHub & Third-Party Integrations',
        body: 'If you connect GitHub, your OAuth access token is encrypted at rest (AES-256-GCM) and used only to read repositories, commits, pull requests, and issues you link. You can disconnect GitHub at any time to delete the stored token.',
      },
      {
        heading: '3. AI Assistant & Payments',
        body: 'When you use the AI Assistant or AI task drafting, relevant workspace context is sent to Groq to generate your response. Payments are handled by Xendit — Tusk never sees or stores your card or e-wallet credentials.',
      },
      {
        heading: '4. Your Control',
        body: 'Shared client links are disabled by default and only expose published updates and project progress when you turn sharing on. You can revoke a share link or disconnect integrations at any time.',
      },
    ],
  },
}

export function AuthScreen() {
  const { socialLogin } = useApp()
  const [error, setError] = useState('')
  const [googleBusy, setGoogleBusy] = useState(false)
  const [legalDoc, setLegalDoc] = useState(null)

  const handleSocial = async (provider) => {
    if (googleBusy) return
    setError('')
    setGoogleBusy(true)
    const result = await socialLogin(provider)
    if (result?.error) {
      setError(result.error)
      setGoogleBusy(false)
    }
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
            disabled={googleBusy}
            whileTap={{ scale: 0.98 }}
          >
            <GoogleLogo />
            <span className="auth-social__text">
              <span className="auth-social__main">
                <b>{googleBusy ? 'Redirecting to Google…' : 'Continue with Google'}</b>
              </span>
              <span className="auth-social__sub">Use your Gmail account to sign in or get started</span>
            </span>
          </motion.button>
          {error ? (
            <p className="form__error" role="alert" style={{ marginTop: 10 }}>
              {error}
            </p>
          ) : null}
        </div>

        <p className="auth-terms">
          By continuing you agree to the{' '}
          <button type="button" className="link-btn" onClick={() => setLegalDoc('terms')}>
            Terms
          </button>{' '}
          and{' '}
          <button type="button" className="link-btn" onClick={() => setLegalDoc('privacy')}>
            Privacy Policy
          </button>
          .
        </p>
      </motion.main>

      <Modal
        open={Boolean(activeDoc)}
        onClose={() => setLegalDoc(null)}
        title={activeDoc?.title ?? ''}
        description={activeDoc?.description ?? ''}
        footer={
          <>
            <span className="modal__footer-spacer" />
            <Button variant="primary" onClick={() => setLegalDoc(null)}>Close</Button>
          </>
        }
      >
        {activeDoc ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
