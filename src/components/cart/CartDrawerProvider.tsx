import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { CartDrawerContext } from '../../context/cartDrawerContext'
import { CartDrawer } from './CartDrawer'

/** Holds whether the cart drawer is open, and renders the drawer itself. */
export function CartDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const openCart = useCallback(() => setIsOpen(true), [])
  const closeCart = useCallback(() => setIsOpen(false), [])
  const value = useMemo(() => ({ isOpen, openCart, closeCart }), [isOpen, openCart, closeCart])

  return (
    <CartDrawerContext value={value}>
      {children}
      <CartDrawer open={isOpen} onClose={closeCart} />
    </CartDrawerContext>
  )
}
