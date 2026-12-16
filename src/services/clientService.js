import { apiRequest } from './api'

export const clientService = {
  getSharedProject(token) {
    return apiRequest(`/client/${encodeURIComponent(token)}`, { auth: false })
  },

  postMessage(token, { text, senderName }) {
    return apiRequest(`/client/${encodeURIComponent(token)}/messages`, {
      method: 'POST',
      auth: false,
      body: { text, senderName },
    })
  },
}
