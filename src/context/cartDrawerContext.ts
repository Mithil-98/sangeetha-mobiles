import { createContext, useContext } from 'react'

interface CartDrawerContextValue {
  isOpen: boolean
  openCart: () => void
  closeCart: () => void
}

export const CartDrawerContext = createContext<CartDrawerContextValue | null>(null)

/** Opens and closes the slide-in cart from anywhere on the site. */
export function useCartDrawer(): CartDrawerContextValue {
  const value = useContext(CartDrawerContext)
  if (!value) throw new Error('useCartDrawer must be used inside CartDrawerProvider')
  return value
}
