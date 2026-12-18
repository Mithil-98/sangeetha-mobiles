import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import type { PlacedOrder } from '../../types/order'
import { formatPrice } from '../../utils/formatPrice'
import { pickThemeColours, tintGlow, tintedCanvas } from '../../utils/pageTint'
import { fullProductName } from '../../utils/productName'
import { PhoneVisual } from '../product/PhoneVisual'

const STATUS_LABELS: Record<string, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

/** One row in "Your orders": pictures, number, date, total. Links to the order. */
export function OrderSummaryCard({ order }: { order: PlacedOrder }) {
  const placedOn = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(order.createdAt))
  const [first, ...rest] = order.items
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0)
  // The picture tile takes the colour of the phone this order spent most on,
  // like the checkout and order pages.
  const [main, second] = pickThemeColours(
    order.items.map((item) => ({ colorHex: item.colorHex ?? null, total: item.lineTotal })),
  )
  const tileStyle = main
    ? {
        backgroundColor: tintedCanvas(main),
        backgroundImage: [
          `radial-gradient(70% 55% at 50% 40%, ${tintGlow(main, 0.15)}, transparent 75%)`,
          ...(second ? [`radial-gradient(60% 50% at 100% 100%, ${tintGlow(second)}, transparent 75%)`] : []),
        ].join(', '),
      }
    : undefined
  const title = first ? `${fullProductName(first.brand, first.productName)}${rest.length ? ` + ${rest.length} more` : ''}` : 'Order'

  return (
    <Link
      to={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
      className="group flex items-center gap-3 rounded-3xl border border-line bg-surface p-4 transition duration-300 ease-premium hover:border-ink sm:gap-6 sm:p-5"
    >
      <span
        aria-hidden="true"
        style={tileStyle}
        className="flex h-16 w-12 shrink-0 items-center justify-center gap-0.5 rounded-xl bg-canvas sm:h-20 sm:w-16 sm:gap-1 sm:rounded-2xl"
      >
        {order.items.slice(0, 2).map((item) => (
          <PhoneVisual
            key={item.sku}
            colorHex={item.colorHex ?? '#8e8e95'}
            lensCount={getPlaceholderArt(item.productSlug ?? '').lensCount}
            kind={getPlaceholderArt(item.productSlug ?? '').kind}
            className={`shadow-none ${order.items.length > 1 ? 'h-[58%]' : 'h-[76%]'}`}
          />
        ))}
      </span>

      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">{title}</p>
        <p className="mt-1 text-sm text-ink-muted">
          <span className="whitespace-nowrap">{order.orderNumber}</span>
          {' · '}
          <span className="whitespace-nowrap">{placedOn}</span>
          {' · '}
          <span className="whitespace-nowrap">
            {itemCount} {itemCount === 1 ? 'item' : 'items'}
          </span>
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-semibold">{formatPrice(order.total)}</span>
          <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-ink-muted">
            {STATUS_LABELS[order.status] ?? order.status}
          </span>
        </p>
      </div>

      <ChevronRight
        className="size-5 shrink-0 text-ink-subtle transition duration-300 ease-premium group-hover:translate-x-0.5 group-hover:text-ink max-sm:hidden"
        strokeWidth={1.75}
      />
    </Link>
  )
}
