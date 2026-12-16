import type { ReactNode } from 'react'
import { Footer } from '../components/layout/Footer'
import { Header } from '../components/layout/Header'

interface SiteLayoutProps {
  children: ReactNode
}

/** The frame shared by every page: header on top, footer at the bottom. */
export function SiteLayout({ children }: SiteLayoutProps) {
  return (
    <div className="flex min-h-svh flex-col">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
