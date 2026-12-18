import type { CartItem } from '../types/cart'
import { productPath } from './productPath'
import { optionText } from './specs'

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

/** Link back to the exact colour, storage, RAM and option that was added. */
export function getCartItemUrl(item: CartItem): string {
  const params = new URLSearchParams()
  if (item.colorName) params.set('colour', item.colorName)
  if (item.storageGb !== null) params.set('storage', String(item.storageGb))
  if (item.ramGb) params.set('ram', String(item.ramGb))
  if (item.optionLabel) params.set('fit', item.optionLabel)
  const query = params.toString()
  return `${productPath(item.productSlug)}${query ? `?${query}` : ''}`
}

/** Colour, option, RAM and storage of a cart line, e.g. ["Blue", "8 GB RAM", "256 GB"]. */
export function cartItemOptions(item: CartItem, formatStorage: (gb: number) => string): string[] {
  return [
    item.colorName,
    item.optionLabel ? optionText(item.optionLabel) : null,
    item.ramGb ? `${item.ramGb} GB RAM` : null,
    item.storageGb !== null ? formatStorage(item.storageGb) : null,
  ].filter((value): value is string => !!value)
}
