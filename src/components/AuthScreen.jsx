import { useState } from 'react'
import { motion } from 'framer-motion'
import { LogIn, UserPlus } from 'lucide-react'
import { useApp } from '../state/store'
import { Brand } from './Sidebar'
import { Button, Field, Segmented } from './ui'

export function AuthScreen() {
  const { register, login } = useApp()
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

  return (
    <div className="auth-shell">
      <motion.main
        className="auth-card"
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 240, damping: 28 }}
      >
        <div className="auth-card__brand">
          <Brand />
        </div>
        <p className="eyebrow">Developer workspace</p>
        <h1 className="auth-card__title">{mode === 'register' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-card__desc">
          {mode === 'register'
            ? 'Start with an empty workspace. Add your first project, then create tasks.'
            : 'Sign in to continue to your projects, tasks and updates.'}
        </p>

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
          className="auth-card__segmented"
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

        <p className="auth-card__switch">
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
      </motion.main>
    </div>
  )
}
