import { apiRequest } from './api'

export const messageService = {
  list(projectId) {
    return apiRequest(`/messages/${projectId}`)
  },

  send(projectId, text) {
    return apiRequest(`/messages/${projectId}`, {
      method: 'POST',
      body: { text },
    })
  },
}
