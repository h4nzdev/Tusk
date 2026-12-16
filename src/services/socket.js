import { io } from 'socket.io-client'
import { API_BASE_URL } from './api'

export function getSocketOrigin() {
  return API_BASE_URL.replace(/\/api\/?$/, '')
}

export function createTuskSocket(auth = {}) {
  return io(getSocketOrigin(), {
    transports: ['websocket', 'polling'],
    withCredentials: true,
    auth,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  })
}
