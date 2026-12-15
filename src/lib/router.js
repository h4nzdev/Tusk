import { useCallback, useEffect, useState } from 'react'

function readLocation() {
  const raw = window.location.hash.replace(/^#/, '')
  const [pathname, search = ''] = raw.split('?')
  return { pathname: pathname || '/overview', search }
}

/**
 * Tiny hash router. Keeps navigation linkable and refresh-safe without
 * pulling in a routing dependency for a frontend-only mock.
 */
export function useRouter() {
  const [location, setLocation] = useState(readLocation)

  useEffect(() => {
    if (!window.location.hash) window.location.replace('#/overview')
    const onChange = () => setLocation(readLocation())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((to) => {
    const next = to.startsWith('#') ? to : `#${to}`
    if (window.location.hash === next) return
    window.location.hash = next
  }, [])

  const segments = location.pathname.split('/').filter(Boolean)
  const query = Object.fromEntries(new URLSearchParams(location.search))

  return { path: location.pathname, segments, query, navigate }
}
