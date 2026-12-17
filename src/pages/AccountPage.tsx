import { Loader2, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { RequireSignIn } from '../components/account/RequireSignIn'
import { Container } from '../components/layout/Container'
import { OrderSummaryCard } from '../components/order/OrderSummaryCard'
import { ButtonLink } from '../components/ui/ButtonLink'
import { ErrorState } from '../components/ui/ErrorState'
import { useMyOrders, useSignOut } from '../hooks/useAccount'
import type { Customer } from '../types/account'

export function AccountPage() {
  return <RequireSignIn>{(customer) => <AccountOverview customer={customer} />}</RequireSignIn>
}

function AccountOverview({ customer }: { customer: Customer }) {
  const navigate = useNavigate()
  const orders = useMyOrders(true)
  const signOut = useSignOut()

  const memberSince = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(
    new Date(customer.createdAt),
  )

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Your account" />

      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="text-4xl font-semibold tracking-tight text-balance break-words hyphens-auto max-[22rem]:text-3xl sm:text-5xl">
            Hello, {customer.fullName}
          </h1>
          <p className="mt-3 text-ink-muted [overflow-wrap:anywhere]">{customer.email}</p>
          <p className="mt-1 text-sm text-ink-muted">Member since {memberSince}</p>
        </div>
        <button
          type="button"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate(undefined, { onSuccess: () => navigate('/', { replace: true }) })}
          className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-3 text-sm font-medium transition duration-300 ease-premium hover:border-ink disabled:opacity-60"
        >
          {signOut.isPending ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
          Sign out
        </button>
      </div>
      {signOut.isError && (
        <p role="alert" className="mt-4 text-sm text-accent">
          We couldn't sign you out. Please try again.
        </p>
      )}

      <section aria-labelledby="orders-heading" className="mt-14">
        <h2 id="orders-heading" className="text-2xl font-semibold tracking-tight">
          Your orders
        </h2>

        <div className="mt-6">
          {orders.isPending ? (
            <ul aria-label="Loading orders" className="space-y-4">
              {[0, 1].map((key) => (
                <li key={key} className="h-28 animate-pulse rounded-3xl bg-line/60" />
              ))}
            </ul>
          ) : orders.isError ? (
            <ErrorState title="Your orders didn't load" onRetry={() => orders.refetch()} />
          ) : orders.data.length === 0 ? (
            <div className="rounded-3xl border border-line bg-surface px-6 py-14 text-center">
              <p className="text-xl font-semibold tracking-tight">No orders yet</p>
              <p className="mt-2 text-ink-muted">Orders you place while signed in will appear here.</p>
              <ButtonLink to="/smartphones" className="mt-6">
                Shop smartphones
              </ButtonLink>
            </div>
          ) : (
            <ul className="space-y-4">
              {orders.data.map((order) => (
                <li key={order.orderNumber}>
                  <OrderSummaryCard order={order} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </Container>
  )
}
