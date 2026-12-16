import { apiRequest } from './api'

export const bugService = {
  create({ subject, details, name, email }) {
    return apiRequest('/bugs', {
      method: 'POST',
      body: { subject, details, name, email },
    })
  },

  list() {
    return apiRequest('/bugs')
  },

  update(id, patch) {
    return apiRequest(`/bugs/${id}`, {
      method: 'PATCH',
      body: patch,
    })
  },
}
