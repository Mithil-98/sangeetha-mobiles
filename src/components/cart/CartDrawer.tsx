import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ShoppingBag, X } from 'lucide-react'
import { Link } from 'react-router'
import { useCart } from '../../hooks/useCart'
import { formatPrice } from '../../utils/formatPrice'
import { pickThemeColours, tintGlowLayers, tintedCanvas } from '../../utils/pageTint'
import { easePremium } from '../../utils/motion'
import { CartLineItem } from './CartLineItem'

interface CartDrawerProps {
  open: boolean
  onClose: () => void
}

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, [tabindex]:not([tabindex="-1"])'

/** Keeps Tab and Shift+Tab inside the open drawer, as a modal dialog should. */
function trapFocus(event: KeyboardEvent, container: HTMLElement) {
  const focusable = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)]
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement

  if (!container.contains(active)) {
    event.preventDefault()
    first.focus()
  } else if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

/** The cart, sliding in from the right as a modal dialog. */
export function CartDrawer({ open, onClose }: CartDrawerProps) {
  const { items, itemCount, subtotal } = useCart()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  // The drawer takes on the colour of the phones in it, like the cart page.
  const themeColours = pickThemeColours(
    items.map((item) => ({ colorHex: item.colorHex, total: item.price * item.quantity })),
  )
  const tint = themeColours[0]
    ? {
        backgroundColor: tintedCanvas(themeColours[0]),
        backgroundImage: tintGlowLayers(themeColours).join(', '),
      }
    : undefined

  useEffect(() => {
    if (!open) return

    // Remember what had focus, so it can get it back when the drawer closes.
    const previouslyFocused = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      else if (event.key === 'Tab' && panelRef.current) trapFocus(event, panelRef.current)
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cart-overlay"
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-50 bg-ink/40"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: easePremium }}
        />
      )}
      {open && (
        <motion.div
          key="cart-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cart-drawer-title"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-canvas shadow-2xl transition-[background-color] duration-700 ease-premium"
          style={tint}
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ duration: 0.45, ease: easePremium }}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5 sm:px-6">
            <h2 id="cart-drawer-title" className="font-semibold">
              Your cart
              {itemCount > 0 && (
                <span className="ml-2 font-normal text-ink-muted">({itemCount})</span>
              )}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              aria-label="Close cart"
              onClick={onClose}
              className="inline-flex size-10 items-center justify-center rounded-full transition duration-300 ease-premium hover:bg-ink/5"
            >
              <X className="size-5" strokeWidth={1.75} />
            </button>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-surface ring-1 ring-line">
                <ShoppingBag className="size-6 text-ink-muted" strokeWidth={1.5} />
              </span>
              <p className="mt-5 font-semibold">Your cart is empty</p>
              <p className="mt-1 text-sm text-ink-muted">Phones you add will appear here.</p>
              <Link
                to="/smartphones"
                onClick={onClose}
                className="mt-6 rounded-full bg-ink px-7 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
              >
                Shop smartphones
              </Link>
            </div>
          ) : (
            <>
              <ul className="flex-1 divide-y divide-line overflow-y-auto overscroll-contain px-5 sm:px-6">
                {items.map((item) => (
                  <CartLineItem key={item.variantId} item={item} onNavigate={onClose} />
                ))}
              </ul>

              <div className="shrink-0 border-t border-line px-5 pt-5 pb-6 sm:px-6">
                <div className="flex justify-between font-semibold">
                  <span>Subtotal</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                <p className="mt-1 text-xs text-ink-subtle">Free delivery. Sample prices only.</p>
                <Link
                  to="/checkout"
                  onClick={onClose}
                  className="mt-5 flex w-full items-center justify-center rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
                >
                  Checkout
                </Link>
                <Link
                  to="/cart"
                  onClick={onClose}
                  className="mt-3 flex w-full items-center justify-center rounded-full border border-line bg-surface px-7 py-3.5 text-sm font-medium transition duration-300 ease-premium hover:border-ink"
                >
                  View cart
                </Link>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
