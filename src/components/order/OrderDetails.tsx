import { Fragment } from 'react'
import { FreeDelivery } from '../cart/FreeDelivery'
import type { PlacedOrder } from '../../types/order'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import { fullProductName } from '../../utils/productName'

interface OrderDetailsProps {
  order: PlacedOrder
  className?: string
}

/** The order card: number, date, delivery town, items and totals. */
export function OrderDetails({ order, className = '' }: OrderDetailsProps) {
  const placedAt = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(order.createdAt))

  return (
    <section
      aria-labelledby="order-details-heading"
      className={`rounded-3xl border border-line bg-surface p-6 sm:p-8 ${className}`}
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
                {fullProductName(item.brand, item.productName)}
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
  )
}
