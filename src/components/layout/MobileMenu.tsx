import { useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { NavLink } from 'react-router'
import { useSession } from '../../hooks/useAccount'
import { primaryNav } from '../../config/navigation'
import { easePremium } from '../../utils/motion'

interface MobileMenuProps {
  id: string
  open: boolean
  onClose: () => void
}

/** Full-width navigation panel shown below the header on small screens. */
export function MobileMenu({ id, open, onClose }: MobileMenuProps) {
  const { customer } = useSession()
  const accountLink = customer
    ? { href: '/account', label: 'Your account' }
    : { href: '/account/sign-in', label: 'Sign in' }
  useEffect(() => {
    if (!open) return

    // Stop the page behind the menu from scrolling while it is open.
    document.body.style.overflow = 'hidden'

    // Close with the Escape key, or if the window grows to desktop width.
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const desktop = window.matchMedia('(min-width: 768px)')
    const handleResize = () => {
      if (desktop.matches) onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    desktop.addEventListener('change', handleResize)

    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', handleKeyDown)
      desktop.removeEventListener('change', handleResize)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.nav
          id={id}
          aria-label="Mobile"
          className="fixed inset-x-0 top-16 bottom-0 z-30 bg-canvas md:hidden"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: easePremium }}
        >
          <ul className="flex flex-col px-5 pt-6 sm:px-8">
            {[...primaryNav, { href: '/wishlist', label: 'Wishlist' }, accountLink].map((link, index) => (
              <motion.li
                key={link.href}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  ease: easePremium,
                  delay: 0.05 + index * 0.05,
                }}
              >
                <NavLink
                  to={link.href}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `block border-b border-line py-5 text-3xl font-semibold tracking-tight ${
                      isActive ? 'text-ink' : 'text-ink-muted'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              </motion.li>
            ))}
          </ul>
        </motion.nav>
      )}
    </AnimatePresence>
  )
}
