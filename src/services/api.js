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

let nextLoadingId = 1
let pendingMutations = []
const loadingListeners = new Set()

function notifyLoading() {
  for (const listener of loadingListeners) listener()
}

export function subscribeGlobalLoading(listener) {
  loadingListeners.add(listener)
  return () => loadingListeners.delete(listener)
}

export function getGlobalLoadingSnapshot() {
  return pendingMutations
}

function defaultMutationLabel(method, path) {
  const upper = String(method || 'GET').toUpperCase()
  const lowerPath = String(path || '').toLowerCase()
  if (upper === 'DELETE' || lowerPath.includes('delete') || lowerPath.includes('remove')) return 'Deleting…'
  if (upper === 'PATCH' || upper === 'PUT') return 'Saving changes…'
  if (lowerPath.includes('/auth/') || lowerPath.includes('/settings')) return 'Saving…'
  return 'Adding…'
}

export async function apiRequest(
  path,
  { method = 'GET', body, auth = true, signal, headers: extraHeaders, trackLoading, loadingLabel } = {},
) {
  const upperMethod = String(method || 'GET').toUpperCase()
  const isMutation = upperMethod === 'POST' || upperMethod === 'PATCH' || upperMethod === 'PUT' || upperMethod === 'DELETE'
  const shouldTrack =
    trackLoading !== undefined
      ? Boolean(trackLoading)
      : isMutation && !String(path || '').startsWith('/notifications')

  let loadingId = null
  if (shouldTrack) {
    loadingId = nextLoadingId++
    pendingMutations = [...pendingMutations, { id: loadingId, label: loadingLabel || defaultMutationLabel(upperMethod, path) }]
    notifyLoading()
  }

  try {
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
        method: upperMethod,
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
  } finally {
    if (loadingId !== null) {
      pendingMutations = pendingMutations.filter((item) => item.id !== loadingId)
      notifyLoading()
    }
  }
}
