const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '')
const ADMIN_TOKEN_KEY = 'tusk-admin-token'

export function getAdminToken() {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setAdminToken(token) {
  try {
    if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token)
    else localStorage.removeItem(ADMIN_TOKEN_KEY)
  } catch { /* ignore */ }
}

async function adminRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = getAdminToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  let res
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Could not reach the Tusk API server.')
  }

  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

export const adminService = {
  login({ email, password }) {
    return adminRequest('/admin/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    })
  },

  listUsers() {
    return adminRequest('/admin/users')
  },

  setUserPlan(userId, plan) {
    return adminRequest(`/admin/users/${userId}/plan`, {
      method: 'PATCH',
      body: { plan },
    })
  },

  deleteUser(userId) {
    return adminRequest(`/admin/users/${userId}`, { method: 'DELETE' })
  },

  listPurchases() {
    return adminRequest('/admin/purchases')
  },

  getLaunchConfig() {
    return adminRequest('/admin/launch', { auth: false })
  },

  updateLaunchConfig(payload) {
    return adminRequest('/admin/launch', {
      method: 'PUT',
      body: payload,
    })
  },
}
