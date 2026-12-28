import { apiRequest } from './api'

export const workflowService = {
  list() {
    return apiRequest('/workflows')
  },

  create(payload) {
    return apiRequest('/workflows', {
      method: 'POST',
      body: payload,
    })
  },

  update(id, patch) {
    return apiRequest(`/workflows/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    })
  },

  remove(id) {
    return apiRequest(`/workflows/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  run(id, payload = {}) {
    return apiRequest(`/workflows/${encodeURIComponent(id)}/run`, {
      method: 'POST',
      body: payload,
    })
  },

  runs(id) {
    return apiRequest(`/workflows/${encodeURIComponent(id)}/runs`)
  },
}
