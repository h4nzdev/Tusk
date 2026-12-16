const TOKEN_KEY = 'tusk-auth-token'

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
).replace(/\/+$/, '')

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* storage can be unavailable in private mode */
  }
}

export function clearAuthToken() {
  setAuthToken('')
}

export async function apiRequest(path, { method = 'GET', body, auth = true, signal, headers: extraHeaders } = {}) {
  const headers = { Accept: 'application/json', ...(extraHeaders || {}) }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = getAuthToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch {
    const error = new Error('Could not reach the Tusk API server.')
    error.status = 0
    throw error
  }

  let data = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Request failed (${response.status}).`)
    error.status = response.status
    error.data = data
    throw error
  }

  return data
}
