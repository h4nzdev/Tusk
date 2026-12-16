import { apiRequest } from './api'

export const updateService = {
  list(projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
    return apiRequest(`/updates${query}`)
  },

  create(payload) {
    return apiRequest('/updates', { method: 'POST', body: payload })
  },

  update(id, patch) {
    return apiRequest(`/updates/${id}`, { method: 'PATCH', body: patch })
  },

  remove(id) {
    return apiRequest(`/updates/${id}`, { method: 'DELETE' })
  },
}
