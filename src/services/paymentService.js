import { apiRequest } from './api'

export const paymentService = {
  createCheckout() {
    return apiRequest('/payments/checkout', { method: 'POST' })
  },

  verifyPurchase(purchaseId) {
    return apiRequest(`/payments/verify/${encodeURIComponent(purchaseId)}`, { method: 'POST' })
  },

  listMine() {
    return apiRequest('/payments/mine')
  },
}
