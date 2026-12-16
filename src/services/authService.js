import { apiRequest } from './api'

export const authService = {
  register({ name, email, password, role }) {
    return apiRequest('/auth/register', {
      method: 'POST',
      auth: false,
      body: { name, email, password, role },
    })
  },

  login({ email, password }) {
    return apiRequest('/auth/login', {
      method: 'POST',
      auth: false,
      body: { email, password },
    })
  },

  me() {
    return apiRequest('/auth/me')
  },

  getGoogleUrl() {
    return apiRequest('/auth/google/url', { auth: false })
  },
}
