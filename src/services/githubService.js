import { apiRequest } from './api'

export const githubService = {
  getConnectUrl(returnTo = '/github') {
    const query = `?returnTo=${encodeURIComponent(returnTo)}`
    return apiRequest(`/github/connect-url${query}`)
  },

  disconnect() {
    return apiRequest('/github/disconnect', { method: 'DELETE' })
  },

  listRepos() {
    return apiRequest('/github/repos')
  },

  getActivity(projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
    return apiRequest(`/github/activity${query}`)
  },
}
