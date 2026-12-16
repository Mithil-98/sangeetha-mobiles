import { useMemo, useSyncExternalStore } from 'react'
import {
  addToCart,
  clearCart,
  getCartItems,
  removeFromCart,
  setCartQuantity,
  subscribe,
} from '../store/cartStore'
import { getCartTotals } from '../utils/cart'

/** The cart's lines, its totals, and the actions that change it. */
export function useCart() {
  const items = useSyncExternalStore(subscribe, getCartItems)
  const totals = useMemo(() => getCartTotals(items), [items])

  return {
    items,
    ...totals,
    addToCart,
    setCartQuantity,
    removeFromCart,
    clearCart,
  }
}
