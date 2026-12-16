import { Outlet, ScrollRestoration } from 'react-router'
import { Footer } from '../components/layout/Footer'
import { Header } from '../components/layout/Header'

/**
 * The frame shared by every page: header on top, footer at the bottom.
 * <Outlet /> is where the router places the current page.
 */
export function SiteLayout() {
  return (
    <div className="flex min-h-svh flex-col">
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {/* Starts each new page at the top, and restores the position on Back */}
      <ScrollRestoration />
    </div>
  )
}
