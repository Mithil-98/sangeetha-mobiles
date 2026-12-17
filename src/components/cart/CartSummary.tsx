import { Link } from 'react-router'
import { formatPrice } from '../../utils/formatPrice'
import { FreeDelivery } from './FreeDelivery'

interface CartSummaryProps {
  itemCount: number
  mrpTotal: number
  savings: number
  subtotal: number
}

/** Price breakdown and the button to go to checkout. */
export function CartSummary({ itemCount, mrpTotal, savings, subtotal }: CartSummaryProps) {
  return (
    <div>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-ink-muted">
            MRP ({itemCount} {itemCount === 1 ? 'item' : 'items'})
          </dt>
          <dd>{formatPrice(mrpTotal)}</dd>
        </div>
        {savings > 0 && (
          <div className="flex justify-between">
            <dt className="text-ink-muted">Discount</dt>
            <dd className="text-success">−{formatPrice(savings)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-ink-muted">Delivery</dt>
          <dd>
            <FreeDelivery />
          </dd>
        </div>
        <div className="flex justify-between border-t border-line pt-4 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(subtotal)}</dd>
        </div>
      </dl>

      <Link
        to="/checkout"
        className="mt-6 flex w-full items-center justify-center rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
      >
        Checkout
      </Link>
      <p className="mt-2 text-center text-xs text-ink-subtle">
        Sample prices. Nothing is charged in this demo.
      </p>
    </div>
  )
}
