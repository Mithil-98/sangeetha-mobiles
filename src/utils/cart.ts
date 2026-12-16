import type { CartItem } from '../types/cart'

export interface CartTotals {
  /** Number of phones, counting quantities (2 of one phone = 2) */
  itemCount: number
  /** Sum of maximum retail prices */
  mrpTotal: number
  /** Sum of selling prices: what the customer pays */
  subtotal: number
  /** How much less than MRP the customer pays */
  savings: number
}

export function getCartTotals(items: CartItem[]): CartTotals {
  let itemCount = 0
  let mrpTotal = 0
  let subtotal = 0
  for (const item of items) {
    itemCount += item.quantity
    mrpTotal += item.mrp * item.quantity
    subtotal += item.price * item.quantity
  }
  return { itemCount, mrpTotal, subtotal, savings: mrpTotal - subtotal }
}

/** Link back to the exact colour and storage that was added. */
export function getCartItemUrl(item: CartItem): string {
  const params = new URLSearchParams()
  if (item.colorName) params.set('colour', item.colorName)
  if (item.storageGb !== null) params.set('storage', String(item.storageGb))
  const query = params.toString()
  return `/smartphones/${item.productSlug}${query ? `?${query}` : ''}`
}
