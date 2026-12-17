import { CheckCircle2 } from 'lucide-react'
import { Navigate, useLocation, useParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { OrderDetails } from '../components/order/OrderDetails'
import { ButtonLink } from '../components/ui/ButtonLink'
import { ProductTint } from '../components/ui/ProductTint'
import { useSession } from '../hooks/useAccount'
import { loadLastOrder, type SavedOrder } from '../utils/lastOrder'

export function OrderConfirmationPage() {
  const { orderNumber = '' } = useParams()
  const location = useLocation()
  // Straight after checkout the order arrives with the navigation; after a
  // refresh it comes from this tab's sessionStorage.
  const fromNavigation = location.state as SavedOrder | null
  const saved =
    fromNavigation?.order?.orderNumber === orderNumber ? fromNavigation : loadLastOrder(orderNumber)
  const order = saved?.order
  const { customer, isPending: sessionPending } = useSession()

  if (!order) {
    // Signed in: the order is in their account (if it is theirs).
    if (customer) return <Navigate to={`/account/orders/${encodeURIComponent(orderNumber)}`} replace />
    if (sessionPending) return null
    return (
      <Container className="py-16 sm:py-24">
        <PageTitle title="Order" />
        <div className="mx-auto max-w-md text-center">
          <h1 className="text-3xl font-semibold tracking-tight">We can't show this order here</h1>
          <p className="mt-3 text-ink-muted">
            Guest order details are only shown in the browser tab they were placed in. Orders
            placed while signed in are saved in your account.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink to={`/account/sign-in?next=${encodeURIComponent(`/account/orders/${orderNumber}`)}`}>
              Sign in
            </ButtonLink>
            <ButtonLink to="/" variant="secondary">
              Back to home
            </ButtonLink>
          </div>
        </div>
      </Container>
    )
  }

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Order placed" />
      <ProductTint colours={saved?.themeColours ?? []} />

      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" strokeWidth={1.5} />
          <h1 className="mt-5 text-3xl font-semibold tracking-tight text-balance break-words sm:text-5xl">
            Thank you, {order.customerName}
          </h1>
          <p className="mt-4 text-lg text-ink-muted">Your order has been placed.</p>
        </div>

        <OrderDetails order={order} className="mt-10" />

        <p className="mt-6 text-center text-xs text-ink-subtle">
          Portfolio demo: this is a sample order. Nothing is charged and nothing will be delivered.
        </p>

        <div className="mt-8 text-center">
          <ButtonLink to="/smartphones">Continue shopping</ButtonLink>
        </div>
      </div>
    </Container>
  )
}
