import { apiRequest } from './api'

export const toolService = {
  getByUser(userId, kind = 'canvas') {
    const query = kind ? `?kind=${encodeURIComponent(kind)}` : ''
    return apiRequest(`/tools/${encodeURIComponent(userId)}${query}`, {
      showGlobalLoading: false,
    })
  },

  save({ kind = 'canvas', name, data }) {
    return apiRequest('/tools/save', {
      method: 'POST',
      body: { kind, name, data },
      loadingLabel: 'Saving to database…',
    })
  },
}
