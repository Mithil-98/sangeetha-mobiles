// Calls to the account endpoints. Sign-in is kept in an HttpOnly cookie that
// the browser sends by itself, so no token is ever handled here.

import type { RegisterRequest, SessionInfo, SignInRequest } from '../types/account'
import type { PlacedOrder } from '../types/order'
import { apiGet, apiPost } from './apiClient'

export function fetchSession(signal?: AbortSignal): Promise<SessionInfo> {
  return apiGet<SessionInfo>('/api/auth/me', signal)
}

export function register(request: RegisterRequest): Promise<SessionInfo> {
  return apiPost<SessionInfo>('/api/auth/register', request)
}

export function signIn(request: SignInRequest): Promise<SessionInfo> {
  return apiPost<SessionInfo>('/api/auth/login', request)
}

export function signOut(): Promise<void> {
  return apiPost<void>('/api/auth/logout', {})
}

export function fetchMyOrders(signal?: AbortSignal): Promise<PlacedOrder[]> {
  return apiGet<PlacedOrder[]>('/api/account/orders', signal)
}

export function fetchMyOrder(orderNumber: string, signal?: AbortSignal): Promise<PlacedOrder> {
  return apiGet<PlacedOrder>(`/api/account/orders/${encodeURIComponent(orderNumber)}`, signal)
}
