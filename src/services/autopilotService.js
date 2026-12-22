import { apiRequest } from './api'

export const autopilotService = {
  get(projectId) {
    return apiRequest(`/autopilot/${encodeURIComponent(projectId)}`)
  },

  update(projectId, patch) {
    return apiRequest(`/autopilot/${encodeURIComponent(projectId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
  },

  connectWebhook(projectId) {
    return apiRequest(`/autopilot/${encodeURIComponent(projectId)}/webhook`, {
      method: 'POST',
    })
  },

  runNow(projectId) {
    return apiRequest(`/autopilot/${encodeURIComponent(projectId)}/run`, {
      method: 'POST',
    })
  },
}
