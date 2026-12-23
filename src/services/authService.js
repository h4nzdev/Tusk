import { apiRequest } from './api'

export const authService = {
  register({ name, email, password, role }) {
    return apiRequest('/auth/register', {
      method: 'POST',
      auth: false,
      body: { name, email, password, role },
    })
  },

  login({ email, password }) {
    return apiRequest('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    })
  },

  me() {
    return apiRequest('/auth/me')
  },

  getGoogleUrl({ popup = false } = {}) {
    return apiRequest(`/auth/google/url${popup ? '?mode=popup' : ''}`, { auth: false })
  },

  saveGroqKey(apiKey) {
    return apiRequest('/auth/groq-key', { method: 'PUT', body: { apiKey } })
  },

  removeGroqKey() {
    return apiRequest('/auth/groq-key', { method: 'DELETE' })
  },

  setUsername(username) {
    return apiRequest('/auth/username', { method: 'PUT', body: { username } })
  },

  setPasscode(passcode) {
    return apiRequest('/auth/passcode', { method: 'PUT', body: { passcode } })
  },

  verifyPasscode(passcode) {
    return apiRequest('/auth/passcode/verify', { method: 'POST', body: { passcode } })
  },

  removePasscode(passcode) {
    return apiRequest('/auth/passcode', { method: 'DELETE', body: { passcode } })
  },

  updateNotifications(emailNotifications) {
    return apiRequest('/auth/notifications', { method: 'PATCH', body: { emailNotifications } })
  },

  updateAiModules(patch) {
    return apiRequest('/auth/ai-modules', { method: 'PATCH', body: patch })
  },

  sendTestEmail() {
    return apiRequest('/auth/test-email', { method: 'POST' })
  },
}
