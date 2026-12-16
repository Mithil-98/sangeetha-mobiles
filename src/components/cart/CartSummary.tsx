import { formatPrice } from '../../utils/formatPrice'

interface CartSummaryProps {
  itemCount: number
  mrpTotal: number
  savings: number
  subtotal: number
}

/** Price breakdown and the (not yet available) checkout button. */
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
          <dd>Calculated at checkout</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-4 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(subtotal)}</dd>
        </div>
      </dl>

      <button
        type="button"
        disabled
        aria-describedby="checkout-note"
        className="mt-6 w-full rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas opacity-40"
      >
        Checkout
      </button>
      <p id="checkout-note" className="mt-2 text-center text-xs text-ink-subtle">
        Checkout is coming soon. Sample prices, nothing is charged.
      </p>
    </div>
  )
}
