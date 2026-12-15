import { useState } from 'react'
import { motion } from 'framer-motion'
import { LogIn, UserPlus } from 'lucide-react'
import { useApp } from '../state/store'
import { Brand } from './Sidebar'
import { Button, Field, Segmented } from './ui'

function AppleLogo() {
  return (
    <svg viewBox="0 0 384 512" width="17" height="20" fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  )
}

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

export function AuthScreen() {
  const { register, login, socialLogin, toast } = useApp()
  const [mode, setMode] = useState('register')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const submit = (event) => {
    event.preventDefault()
    const result =
      mode === 'register'
        ? register({ name, email, password })
        : login({ email, password })
    if (result?.error) setError(result.error)
  }

  const handleSocial = (provider) => {
    setError('')
    const result = socialLogin(provider)
    if (result?.error) setError(result.error)
  }

  const mockLink = (label) => {
    toast(`${label} is not included in this mock`, 'neutral')
  }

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
          Your projects, tasks and updates are saved to your Tusk account, so they follow you to any device.
        </p>

        <div className="auth-oauth">
          <motion.button
            type="button"
            className="auth-social auth-social--apple"
            onClick={() => handleSocial('apple')}
            whileTap={{ scale: 0.98 }}
          >
            <AppleLogo />
            Continue with Apple
          </motion.button>
          <motion.button
            type="button"
            className="auth-social auth-social--google"
            onClick={() => handleSocial('google')}
            whileTap={{ scale: 0.98 }}
          >
            <span className="auth-social__avatar" aria-hidden="true">
              HG
            </span>
            <span className="auth-social__text">
              <span className="auth-social__main">
                Continue as <b>Hanz Christian Angelo G</b>
              </span>
              <span className="auth-social__sub">hanzhmagbal@gmail.com</span>
            </span>
            <GoogleLogo />
          </motion.button>
          <p className="auth-oauth__note">Mock buttons for this demo. No real sign-in happens.</p>
        </div>

        <div className="auth-divider" aria-hidden="true">
          <span>or continue with email</span>
        </div>

        <div className="auth-email">
          <Segmented
            label="Account mode"
            value={mode}
            onChange={(value) => {
              setMode(value)
              setError('')
            }}
            options={[
              { value: 'register', label: 'Register' },
              { value: 'login', label: 'Login' },
            ]}
          />

          <form className="form auth-form" onSubmit={submit} noValidate>
            {mode === 'register' ? (
              <Field label="Full name" htmlFor="auth-name" required>
                <input
                  id="auth-name"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Alex Morgan"
                  autoComplete="name"
                  autoFocus
                />
              </Field>
            ) : null}
            <Field label="Email" htmlFor="auth-email" required>
              <input
                id="auth-email"
                className="input"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@studio.com"
                autoComplete="email"
                autoFocus={mode === 'login'}
              />
            </Field>
            <Field label="Password" htmlFor="auth-password" required hint="Demo only: stored locally in this browser. Use at least 6 characters.">
              <input
                id="auth-password"
                className="input"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
            </Field>
            {error ? (
              <p className="form__error" role="alert">
                {error}
              </p>
            ) : null}
            <Button variant="primary" type="submit" icon={mode === 'register' ? UserPlus : LogIn} className="auth-form__submit">
              {mode === 'register' ? 'Create account' : 'Login'}
            </Button>
          </form>

          <p className="auth-switch">
            {mode === 'register' ? (
              <>
                Already have an account?{' '}
                <button type="button" className="link-btn" onClick={() => { setMode('login'); setError('') }}>
                  Login
                </button>
              </>
            ) : (
              <>
                New to Tusk?{' '}
                <button type="button" className="link-btn" onClick={() => { setMode('register'); setError('') }}>
                  Register
                </button>
              </>
            )}
          </p>
        </div>

        <p className="auth-terms">
          By continuing you agree to the{' '}
          <button type="button" className="link-btn" onClick={() => mockLink('Terms')}>
            Terms
          </button>{' '}
          and{' '}
          <button type="button" className="link-btn" onClick={() => mockLink('Privacy Policy')}>
            Privacy Policy
          </button>
          .
        </p>
      </motion.main>
    </div>
  )
}
