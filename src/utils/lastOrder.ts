// Remembers the order just placed for this browser tab only (sessionStorage),
// so the confirmation page still works after a refresh. Holds only what the
// server returned: no phone number, email or street address.

import type { PlacedOrder } from '../types/order'

const STORAGE_KEY = 'sangeetha-mobiles.last-order.v1'

export function saveLastOrder(order: PlacedOrder) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(order))
  } catch {
    // Storage blocked: the confirmation still shows until the page is refreshed.
  }
}

export function loadLastOrder(orderNumber: string): PlacedOrder | null {
  try {
    const saved = window.sessionStorage.getItem(STORAGE_KEY)
    if (!saved) return null
    const order = JSON.parse(saved) as Partial<PlacedOrder>
    if (order.orderNumber !== orderNumber || !Array.isArray(order.items)) return null
    return order as PlacedOrder
  } catch {
    return null
  }
}
