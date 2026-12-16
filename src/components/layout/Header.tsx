import { useCallback, useState } from 'react'
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { motion } from 'motion/react'
import { NavLink } from 'react-router'
import { primaryNav } from '../../config/navigation'
import { useCartDrawer } from '../../context/cartDrawerContext'
import { useCart } from '../../hooks/useCart'
import { useScrolled } from '../../hooks/useScrolled'
import { IconButton } from '../ui/IconButton'
import { Container } from './Container'
import { Logo } from './Logo'
import { MobileMenu } from './MobileMenu'

const MOBILE_MENU_ID = 'mobile-menu'

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const scrolled = useScrolled()
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const { itemCount } = useCart()
  const { openCart } = useCartDrawer()

  return (
    <header
      className={`sticky top-0 z-40 border-b bg-canvas transition-colors duration-300 ease-premium ${
        scrolled || menuOpen ? 'border-line' : 'border-transparent'
      }`}
    >
      <Container className="flex h-16 items-center justify-between gap-[12px] sm:gap-6">
        <Logo />

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-8">
            {primaryNav.map((link) => (
              <li key={link.href}>
                <NavLink
                  to={link.href}
                  className={({ isActive }) =>
                    `text-sm font-medium transition-colors duration-300 ease-premium hover:text-ink ${
                      isActive ? 'text-ink' : 'text-ink-muted'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-[4px]">
          <IconButton label="Search">
            <Search className="size-[20px]" strokeWidth={1.75} />
          </IconButton>
          <IconButton label="Account" className="max-sm:hidden">
            <User className="size-[20px]" strokeWidth={1.75} />
          </IconButton>
          <IconButton
            label={`Cart, ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
            aria-haspopup="dialog"
            onClick={() => {
              setMenuOpen(false)
              openCart()
            }}
          >
            <ShoppingBag className="size-[20px]" strokeWidth={1.75} />
            {itemCount > 0 && (
              // key makes the badge "pop" each time the count changes
              <motion.span
                key={itemCount}
                aria-hidden="true"
                initial={{ scale: 0.5 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                className="absolute top-[4px] right-[2px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-ink px-[4px] text-[10px] font-semibold text-canvas"
              >
                {itemCount > 9 ? '9+' : itemCount}
              </motion.span>
            )}
          </IconButton>
          <IconButton
            label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls={MOBILE_MENU_ID}
            onClick={() => setMenuOpen((open) => !open)}
            className="md:hidden"
          >
            {menuOpen ? (
              <X className="size-[20px]" strokeWidth={1.75} />
            ) : (
              <Menu className="size-[20px]" strokeWidth={1.75} />
            )}
          </IconButton>
        </div>
      </Container>

      <MobileMenu id={MOBILE_MENU_ID} open={menuOpen} onClose={closeMenu} />
    </header>
  )
}
