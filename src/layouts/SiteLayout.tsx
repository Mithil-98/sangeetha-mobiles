import { Outlet, ScrollRestoration } from 'react-router'
import { CartDrawerProvider } from '../components/cart/CartDrawerProvider'
import { CompareTray } from '../components/compare/CompareTray'
import { Footer } from '../components/layout/Footer'
import { Header } from '../components/layout/Header'
import { SearchProvider } from '../components/search/SearchProvider'

/**
 * The frame shared by every page: header on top, footer at the bottom.
 * <Outlet /> is where the router places the current page.
 */
export function SiteLayout() {
  return (
    <CartDrawerProvider>
      <SearchProvider>
        <div className="flex min-h-svh flex-col">
          <Header />
          <main className="flex-1">
            <Outlet />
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
