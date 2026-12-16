import { apiRequest } from './api'

export const taskService = {
  list(projectId) {
    const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''
    return apiRequest(`/tasks${query}`)
  },

  create(payload) {
    return apiRequest('/tasks', { method: 'POST', body: payload })
  },

  createMany({ projectId, milestoneId, titles }) {
    return apiRequest('/tasks/bulk', {
      method: 'POST',
      body: { projectId, milestoneId, titles },
    })
  },

  update(id, patch) {
    return apiRequest(`/tasks/${id}`, { method: 'PATCH', body: patch })
  },

  remove(id) {
    return apiRequest(`/tasks/${id}`, { method: 'DELETE' })
  },

  removeMany(ids) {
    return apiRequest('/tasks/bulk-delete', { method: 'POST', body: { ids } })
  },
}
