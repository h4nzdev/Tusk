import { apiRequest } from './api'

const PASSCODE_PREFIX = 'tusk-client-passcode:'

export function getClientPasscode(token) {
  if (!token || typeof window === 'undefined') return ''
  try {
    return sessionStorage.getItem(`${PASSCODE_PREFIX}${token}`) || ''
  } catch {
    return ''
  }
}

export function saveClientPasscode(token, code) {
  if (!token || typeof window === 'undefined') return
  try {
    const clean = String(code || '').trim().toUpperCase()
    if (clean) sessionStorage.setItem(`${PASSCODE_PREFIX}${token}`, clean)
    else sessionStorage.removeItem(`${PASSCODE_PREFIX}${token}`)
  } catch { /* ignore */ }
}

function passcodeHeaders(token, explicitPasscode) {
  const code = String(explicitPasscode ?? getClientPasscode(token) ?? '').trim().toUpperCase()
  return code ? { 'X-Share-Passcode': code } : undefined
}

export const clientService = {
  getSharedProject(token, passcode) {
    return apiRequest(`/client/${encodeURIComponent(token)}`, {
      auth: false,
      headers: passcodeHeaders(token, passcode),
    })
  },

  getSharedOverview(token, passcode) {
    return apiRequest(`/client/${encodeURIComponent(token)}/overview`, {
      auth: false,
      headers: passcodeHeaders(token, passcode),
    })
  },

  postMessage(token, { text, senderName }) {
    return apiRequest(`/client/${encodeURIComponent(token)}/messages`, {
      method: 'POST',
      auth: false,
      headers: passcodeHeaders(token),
      body: { text, senderName },
    })
  },

  addMilestone(token, label) {
    return apiRequest(`/client/${encodeURIComponent(token)}/milestones`, {
      method: 'POST',
      auth: false,
      headers: passcodeHeaders(token),
      body: { label },
    })
  },

  updateMilestone(token, milestoneId, payload) {
    return apiRequest(`/client/${encodeURIComponent(token)}/milestones/${encodeURIComponent(milestoneId)}`, {
      method: 'PATCH',
      auth: false,
      headers: passcodeHeaders(token),
      body: payload,
    })
  },

  addTasks(token, payload) {
    return apiRequest(`/client/${encodeURIComponent(token)}/tasks`, {
      method: 'POST',
      auth: false,
      headers: passcodeHeaders(token),
      body: payload,
    })
  },

  updateTask(token, taskId, payload) {
    return apiRequest(`/client/${encodeURIComponent(token)}/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      auth: false,
      headers: passcodeHeaders(token),
      body: payload,
    })
  },

  chat(token, { message, history = [] }) {
    return apiRequest(`/client/${encodeURIComponent(token)}/assistant`, {
      method: 'POST',
      auth: false,
      headers: passcodeHeaders(token),
      body: { message, history },
    })
  },

  draftTasks(token, { milestoneLabel, prompt = '', existingTitles = [] }) {
    return apiRequest(`/client/${encodeURIComponent(token)}/draft-tasks`, {
      method: 'POST',
      auth: false,
      headers: passcodeHeaders(token),
      body: { milestoneLabel, prompt, existingTitles },
    })
  },
}
