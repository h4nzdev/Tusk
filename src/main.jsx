import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

function handleOAuthPopupCallback() {
  if (typeof window === 'undefined') return false
  const hash = window.location.hash || ''
  const params = new URLSearchParams(window.location.search)
  const tokenMatch = hash.match(/oauth_token=([^&]+)/)
  const authErr = params.get('auth_error') || ''
  if (!tokenMatch?.[1] && !authErr) return false

  const isPopup =
    window.name === 'tusk-google-oauth' ||
    hash.includes('oauth_popup=1') ||
    params.get('oauth_popup') === '1' ||
    Boolean(window.opener && window.opener !== window)
  if (!isPopup) return false

  const payload = {
    type: 'tusk:google-oauth',
    token: tokenMatch?.[1] ? decodeURIComponent(tokenMatch[1]) : '',
    error: authErr,
    ts: Date.now(),
  }

  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, window.location.origin)
    }
  } catch { /* ignore */ }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('tusk-google-oauth')
      ch.postMessage(payload)
      ch.close()
    }
  } catch { /* ignore */ }

  try {
    localStorage.setItem('tusk-oauth-popup-result', JSON.stringify(payload))
  } catch { /* ignore */ }

  try {
    window.history.replaceState({}, '', '/')
  } catch { /* ignore */ }

  window.close()

  const root = document.getElementById('root')
  if (root) {
    root.innerHTML =
      '<div style="min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;color:#5a6780;font-size:14px;">Signed in! Returning to Tusk…</div>'
  }
  return true
}

if (!handleOAuthPopupCallback()) {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
