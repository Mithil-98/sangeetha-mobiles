// Remembers the order just placed for this browser tab only (sessionStorage),
// so the confirmation page still works after a refresh. Holds only what the
// server returned: no phone number, email or street address.

import type { PlacedOrder } from '../types/order'
import { isThemeColour } from './pageTint'

const STORAGE_KEY = 'sangeetha-mobiles.last-order.v2'

export interface SavedOrder {
  order: PlacedOrder
  /** Product colours for the page tint, most important first. */
  themeColours: string[]
}

export function saveLastOrder(saved: SavedOrder) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  } catch {
    // Storage blocked: the confirmation still shows until the page is refreshed.
  }
}

export function loadLastOrder(orderNumber: string): SavedOrder | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw) as Partial<SavedOrder>
    const order = saved.order as Partial<PlacedOrder> | undefined
    if (order?.orderNumber !== orderNumber || !Array.isArray(order.items)) return null
    const themeColours = Array.isArray(saved.themeColours)
      ? saved.themeColours.filter(isThemeColour)
      : []
    return { order: order as PlacedOrder, themeColours }
  } catch {
    return null
  }
}
