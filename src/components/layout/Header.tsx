import { useCallback, useState } from 'react'
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { NavLink } from 'react-router'
import { primaryNav } from '../../config/navigation'
import { useScrolled } from '../../hooks/useScrolled'
import { IconButton } from '../ui/IconButton'
import { Container } from './Container'
import { Logo } from './Logo'
import { MobileMenu } from './MobileMenu'

interface HeaderProps {
  /** Number of items in the cart. Will come from the cart once it exists. */
  cartItemCount?: number
}

const MOBILE_MENU_ID = 'mobile-menu'

export function Header({ cartItemCount = 0 }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const scrolled = useScrolled()
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  return (
    <header
      className={`sticky top-0 z-40 border-b bg-canvas transition-colors duration-300 ease-premium ${
        scrolled || menuOpen ? 'border-line' : 'border-transparent'
      }`}
    >
      <Container className="flex h-16 items-center justify-between gap-3 sm:gap-6">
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

        <div className="flex items-center gap-1">
          <IconButton label="Search">
            <Search className="size-5" strokeWidth={1.75} />
          </IconButton>
          <IconButton label="Account" className="max-sm:hidden">
            <User className="size-5" strokeWidth={1.75} />
          </IconButton>
          <IconButton label={`Cart, ${cartItemCount} items`}>
            <ShoppingBag className="size-5" strokeWidth={1.75} />
            {cartItemCount > 0 && (
              <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-canvas">
                {cartItemCount}
              </span>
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
              <X className="size-5" strokeWidth={1.75} />
            ) : (
              <Menu className="size-5" strokeWidth={1.75} />
            )}
          </IconButton>
        </div>
      </Container>

      <MobileMenu id={MOBILE_MENU_ID} open={menuOpen} onClose={closeMenu} />
    </header>
  )
}
