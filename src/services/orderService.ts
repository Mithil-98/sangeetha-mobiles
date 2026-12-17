import type { OrderRequest, PlacedOrder } from '../types/order'
import { apiPost } from './apiClient'

export function placeOrder(request: OrderRequest): Promise<PlacedOrder> {
  return apiPost<PlacedOrder>('/api/orders', request)
}
