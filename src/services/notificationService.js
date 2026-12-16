import { apiRequest } from './api'

export const notificationService = {
  list() {
    return apiRequest('/notifications')
  },

  markRead(id) {
    return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
  },

  markAllRead() {
    return apiRequest('/notifications/read-all', { method: 'PATCH' })
  },
}
