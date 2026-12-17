// The cart, saved in the browser's localStorage so it survives a refresh.
//
// This is a tiny "external store": React components read it through
// useSyncExternalStore (see hooks/useCart.ts) and re-render when it changes.
// When accounts arrive in Phase 4, the cart can move to the server and only
// this file needs to change.

import type { CartItem, CartItemInput } from '../types/cart'

const STORAGE_KEY = 'sangeetha-mobiles.cart.v1'

/** Most units of one variant a customer can buy in one order. */
export const MAX_QUANTITY_PER_ITEM = 5

const EMPTY_CART: CartItem[] = []

const listeners = new Set<() => void>()
let items: CartItem[] = load()

// ---------------------------------------------------------------------------
// Saving and loading. Anything in localStorage could have been edited by
// hand, so every saved line is checked before it is used.
// ---------------------------------------------------------------------------

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  const isNumber = (key: string) => typeof item[key] === 'number' && Number.isFinite(item[key])
  const isText = (key: string) => typeof item[key] === 'string'
  const isTextOrNull = (key: string) => item[key] === null || isText(key)
  return (
    Number.isInteger(item.variantId) &&
    Number.isInteger(item.quantity) &&
    isNumber('mrp') &&
    isNumber('price') &&
    isText('sku') &&
    isText('productSlug') &&
    isText('brand') &&
    isText('name') &&
    isTextOrNull('colorName') &&
    isTextOrNull('colorHex') &&
    (item.storageGb === null || isNumber('storageGb'))
  )
}

function clampQuantity(quantity: number): number {
  return Math.min(Math.max(Math.trunc(quantity), 1), MAX_QUANTITY_PER_ITEM)
}

function load(): CartItem[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) return EMPTY_CART
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return EMPTY_CART
    return parsed
      .filter(isCartItem)
      .map((item) => ({ ...item, quantity: clampQuantity(item.quantity) }))
  } catch {
    // Storage blocked or data unreadable: start with an empty cart.
    return EMPTY_CART
  }
}

function notify() {
  for (const listener of listeners) listener()
}

function save(next: CartItem[]) {
  items = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the cart still works until the page closes.
  }
  notify()
}

// Keep every open tab in step: another tab changing the cart fires "storage".
window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    items = load()
    notify()
  }
})

// ---------------------------------------------------------------------------
// Reading (used by useSyncExternalStore)
// ---------------------------------------------------------------------------

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getCartItems(): CartItem[] {
  return items
}

// ---------------------------------------------------------------------------
// Changing the cart
// ---------------------------------------------------------------------------

/** Adds units of a variant, up to the limit. Returns how many were added. */
export function addToCart(input: CartItemInput, quantity = 1): number {
  const existing = items.find((item) => item.variantId === input.variantId)
  const current = existing?.quantity ?? 0
  const added = Math.max(0, Math.min(quantity, MAX_QUANTITY_PER_ITEM - current))
  if (added === 0) return 0

  if (existing) {
    save(
      items.map((item) =>
        item.variantId === input.variantId
          ? // Refresh the copied details too, in case the price changed.
            { ...input, quantity: current + added }
          : item,
      ),
    )
  } else {
    save([...items, { ...input, quantity: added }])
  }
  return added
}

export function setCartQuantity(variantId: number, quantity: number) {
  save(
    items.map((item) =>
      item.variantId === variantId ? { ...item, quantity: clampQuantity(quantity) } : item,
    ),
  )
}

export function removeFromCart(variantId: number) {
  save(items.filter((item) => item.variantId !== variantId))
}

export function clearCart() {
  save(EMPTY_CART)
}

// ---------------------------------------------------------------------------
// Bringing the cart back in line with the store, after the server refused an
// order because something changed (see CheckoutPage).
// ---------------------------------------------------------------------------

/** Uses the server's current prices. */
export function updateCartPrices(updates: { variantId: number; price: number; mrp: number }[]) {
  const byId = new Map(updates.map((update) => [update.variantId, update]))
  save(
    items.map((item) => {
      const update = byId.get(item.variantId)
      return update ? { ...item, price: update.price, mrp: update.mrp } : item
    }),
  )
}

/** Lowers quantities to what is in stock, removing lines with none left. */
export function limitCartQuantities(limits: { variantId: number; available: number }[]) {
  const byId = new Map(limits.map((limit) => [limit.variantId, limit.available]))
  save(
    items.flatMap((item) => {
      const available = byId.get(item.variantId)
      if (available === undefined) return [item]
      if (available <= 0) return []
      return [{ ...item, quantity: Math.min(item.quantity, available) }]
    }),
  )
}

export function removeManyFromCart(variantIds: number[]) {
  const remove = new Set(variantIds)
  save(items.filter((item) => !remove.has(item.variantId)))
}
