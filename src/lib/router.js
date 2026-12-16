import { useCallback, useEffect, useState } from 'react'

function readLocation() {
  const hashRaw = window.location.hash.replace(/^#/, '')
  if (hashRaw) {
    const [pathname, search = ''] = hashRaw.split('?')
    return { pathname: pathname || '/overview', search }
  }
  const path = window.location.pathname
  if (path && path !== '/') {
    return { pathname: path, search: window.location.search.replace(/^\?/, '') }
  }
  return { pathname: '/overview', search: '' }
}

/**
 * Tiny hash router. Keeps navigation linkable and refresh-safe without
 * pulling in a routing dependency for a frontend-only mock.
 */
export function useRouter() {
  const [location, setLocation] = useState(readLocation)

  useEffect(() => {
    if (!window.location.hash) {
      const path = window.location.pathname
      if (path && path !== '/') {
        const search = window.location.search || ''
        window.history.replaceState({}, '', `/#${path}${search}`)
      } else {
        window.location.replace('#/overview')
      }
    }
    const onChange = () => setLocation(readLocation())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((to) => {
    const next = to.startsWith('#') ? to : `#${to}`
    if (window.location.hash === next) return
    window.location.hash = next
  }, [])

  const setQuery = useCallback((patch) => {
    const current = readLocation()
    const params = new URLSearchParams(current.search)
    for (const [k, v] of Object.entries(patch || {})) {
      if (v === null || v === undefined || v === '') params.delete(k)
      else params.set(k, String(v))
    }
    const qs = params.toString()
    const next = `#${current.pathname}${qs ? `?${qs}` : ''}`
    if (window.location.hash === next) return
    window.location.hash = next
  }, [])

  const segments = location.pathname.split('/').filter(Boolean)
  const query = Object.fromEntries(new URLSearchParams(location.search))

  return { path: location.pathname, segments, query, navigate, setQuery }
}
