import { Fragment } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { useLocation, useParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { FreeDelivery } from '../components/cart/FreeDelivery'
import { Container } from '../components/layout/Container'
import { ButtonLink } from '../components/ui/ButtonLink'
import { ProductTint } from '../components/ui/ProductTint'
import { formatStorage } from '../utils/catalogueFilters'
import { formatPrice } from '../utils/formatPrice'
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

  if (!order) {
    return (
      <Container className="py-16 sm:py-24">
        <PageTitle title="Order" />
        <div className="mx-auto max-w-md text-center">
          <h1 className="text-3xl font-semibold tracking-tight">We can't show this order here</h1>
          <p className="mt-3 text-ink-muted">
            Order details are only shown in the browser tab they were placed in. Order tracking
            comes in a later version.
          </p>
          <ButtonLink to="/" className="mt-8">
            Back to home
          </ButtonLink>
        </div>
      </Container>
    )
  }

  const placedAt = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(order.createdAt))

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

        <section
          aria-labelledby="order-details-heading"
          className="mt-10 rounded-3xl border border-line bg-surface p-6 sm:p-8"
        >
          <h2 id="order-details-heading" className="sr-only">
            Order details
          </h2>
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-ink-muted">Order number</dt>
              <dd className="mt-1 font-semibold tracking-wide">{order.orderNumber}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Placed</dt>
              <dd className="mt-1 font-medium">{placedAt}</dd>
            </div>
            <div>
              <dt className="text-ink-muted">Delivering to</dt>
              <dd className="mt-1 font-medium">
                {order.city}, {order.state}
              </dd>
            </div>
          </dl>

          <ul className="mt-6 divide-y divide-line border-y border-line">
            {order.items.map((item) => (
              <li key={item.sku} className="flex justify-between gap-4 py-4 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {item.brand} {item.productName}
                  </p>
                  <p className="text-ink-muted">
                    {/* Each part stays on one line, e.g. "256 GB" and "Qty 2" never split */}
                    {[
                      item.colorName,
                      item.storageGb !== null ? formatStorage(item.storageGb) : null,
                      `Qty ${item.quantity}`,
                    ]
                      .filter((part): part is string => Boolean(part))
                      .map((part, index) => (
                        <Fragment key={part}>
                          {/* The separator sits outside, so the line can wrap there */}
                          {index > 0 && ' · '}
                          <span className="whitespace-nowrap">{part}</span>
                        </Fragment>
                      ))}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="flex flex-col items-end sm:flex-row sm:items-baseline sm:gap-x-2">
                    {item.unitMrp > item.unitPrice && (
                      <del className="text-xs text-ink-subtle">
                        <span className="sr-only">MRP </span>
                        {formatPrice(item.unitMrp * item.quantity)}
                      </del>
                    )}
                    <span className="font-medium">{formatPrice(item.lineTotal)}</span>
                  </p>
                  {item.quantity > 1 && (
                    <p className="text-xs text-ink-subtle">{formatPrice(item.unitPrice)} each</p>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <dl className="mt-5 space-y-3 text-sm">
            {order.discountTotal > 0 && (
              <div className="flex justify-between">
                <dt className="text-ink-muted">You saved</dt>
                <dd className="text-success">{formatPrice(order.discountTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-ink-muted">Delivery</dt>
              <dd>{order.deliveryFee > 0 ? formatPrice(order.deliveryFee) : <FreeDelivery />}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-4 text-base font-semibold">
              <dt>Total (pay on delivery)</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </section>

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
