import { Link, useParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { RequireSignIn } from '../components/account/RequireSignIn'
import { Container } from '../components/layout/Container'
import { OrderDetails } from '../components/order/OrderDetails'
import { ButtonLink } from '../components/ui/ButtonLink'
import { ErrorState } from '../components/ui/ErrorState'
import { ProductTint } from '../components/ui/ProductTint'
import { useMyOrder } from '../hooks/useAccount'
import { ApiError } from '../services/apiClient'
import { pickThemeColours } from '../utils/pageTint'

export function AccountOrderPage() {
  return <RequireSignIn>{() => <SavedOrder />}</RequireSignIn>
}

function SavedOrder() {
  const { orderNumber = '' } = useParams()
  const order = useMyOrder(orderNumber, true)

  const backLink = (
    <nav aria-label="Breadcrumb" className="text-sm text-ink-muted">
      <Link to="/account" className="underline-offset-4 hover:text-ink hover:underline">
        ← Your account
      </Link>
    </nav>
  )

  if (order.isPending) {
    return (
      <Container className="py-12 sm:py-16">
        {backLink}
        <div aria-hidden="true" className="mx-auto mt-10 h-96 max-w-2xl animate-pulse rounded-3xl bg-line/60" />
      </Container>
    )
  }

  if (order.isError) {
    const notFound = order.error instanceof ApiError && order.error.status === 404
    return (
      <Container className="py-12 sm:py-16">
        <PageTitle title="Order" />
        {backLink}
        <div className="mx-auto mt-10 max-w-2xl">
          {notFound ? (
            <div className="rounded-3xl border border-line bg-surface px-6 py-14 text-center">
              <h1 className="text-2xl font-semibold tracking-tight">We couldn't find this order</h1>
              <p className="mt-2 text-ink-muted">It isn't one of the orders in your account.</p>
              <ButtonLink to="/account" className="mt-6">
                See your orders
              </ButtonLink>
            </div>
          ) : (
            <ErrorState title="This order didn't load" onRetry={() => order.refetch()} />
          )}
        </div>
      </Container>
    )
  }

  const themeColours = pickThemeColours(
    order.data.items.map((item) => ({ colorHex: item.colorHex ?? null, total: item.lineTotal })),
  )

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title={`Order ${order.data.orderNumber}`} />
      <ProductTint colours={themeColours} />
      {backLink}
      <div className="mx-auto mt-6 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Order {order.data.orderNumber}</h1>
        <OrderDetails order={order.data} className="mt-8" />
        <p className="mt-6 text-center text-xs text-ink-subtle">
          Portfolio demo: this is a sample order. Nothing is charged and nothing will be delivered.
        </p>
      </div>
    </Container>
  )
}
