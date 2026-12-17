import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useSession } from '../../hooks/useAccount'
import type { Customer } from '../../types/account'
import { Container } from '../layout/Container'

interface RequireSignInProps {
  children: (customer: Customer) => ReactNode
}

/**
 * Shows its content only to a signed-in customer. Anyone else goes to the
 * sign-in page, and comes back here afterwards. (The server checks again on
 * every request; this only decides what the page shows.)
 */
export function RequireSignIn({ children }: RequireSignInProps) {
  const location = useLocation()
  const { customer, isPending } = useSession()

  if (isPending) {
    return (
      <Container className="py-16 sm:py-24">
        <div aria-hidden="true" className="h-10 w-64 max-w-full animate-pulse rounded-full bg-line" />
        <div aria-hidden="true" className="mt-10 h-40 animate-pulse rounded-3xl bg-line/60" />
      </Container>
    )
  }

  if (!customer) {
    const here = location.pathname + location.search
    return <Navigate to={`/account/sign-in?next=${encodeURIComponent(here)}`} replace />
  }

  return children(customer)
}
