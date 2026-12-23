import { apiRequest } from './api'

export const dataService = {
  exportWorkspace() {
    return apiRequest('/data/export', {
      method: 'GET',
      trackLoading: true,
      loadingLabel: 'Exporting…',
    })
  },

  importWorkspace(payload, mode = 'merge') {
    return apiRequest(`/data/import?mode=${encodeURIComponent(mode)}`, {
      method: 'POST',
      body: payload,
      loadingLabel: 'Importing…',
    })
  },
}
