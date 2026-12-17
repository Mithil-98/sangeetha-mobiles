import { motion } from 'motion/react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { CartDrawerProvider } from '../components/cart/CartDrawerProvider'
import { CompareTray } from '../components/compare/CompareTray'
import { Footer } from '../components/layout/Footer'
import { Header } from '../components/layout/Header'
import { SearchProvider } from '../components/search/SearchProvider'
import { easePremium } from '../utils/motion'

/**
 * The frame shared by every page: header on top, footer at the bottom.
 * <Outlet /> is where the router places the current page.
 */
export function SiteLayout() {
  const { pathname } = useLocation()
  return (
    <CartDrawerProvider>
      <SearchProvider>
        <div className="flex min-h-svh flex-col">
          <Header />
          <main className="flex-1">
            {/* Each new page fades up softly. Enter only, so navigation never waits. */}
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: easePremium }}
            >
              <Outlet />
            </motion.div>
          </main>
          <Footer />
          <CompareTray />
          {/* Starts each new page at the top, and restores the position on Back */}
          <ScrollRestoration />
        </div>
      </SearchProvider>
    </CartDrawerProvider>
  )
}
