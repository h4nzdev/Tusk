import { apiRequest } from './api'

export const assistantService = {
  chat({ message, projectId = null, history = [] }) {
    return apiRequest('/assistant/chat', {
      method: 'POST',
      body: { message, projectId, history },
    })
  },
}
