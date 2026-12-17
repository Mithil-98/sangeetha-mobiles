import { STANDARD_DELIVERY_FEE } from '../../config/delivery'
import { formatPrice } from '../../utils/formatPrice'

/** "₹99 Free": the usual charge crossed out, then Free. */
export function FreeDelivery() {
  return (
    <span className="inline-flex items-baseline gap-2">
      <del className="text-ink-subtle">
        <span className="sr-only">Usually </span>
        {formatPrice(STANDARD_DELIVERY_FEE)}
      </del>
      <span className="font-medium text-success">Free</span>
    </span>
  )
}
