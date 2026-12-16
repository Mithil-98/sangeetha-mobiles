import { MapPin } from 'lucide-react'
import type { StoreStock } from '../../services/catalogueService'
import { describeStock, getStockStatus } from '../../utils/stock'

const statusClasses = {
  'in-stock': 'text-success',
  low: 'text-warning',
  out: 'text-ink-subtle',
} as const

const dotClasses = {
  'in-stock': 'bg-success',
  low: 'bg-warning',
  out: 'bg-line',
} as const

/** Stock of the selected variant in each store. */
export function StoreAvailability({ stores }: { stores: StoreStock[] }) {
  const inStockCount = stores.filter(({ stock }) => (stock?.quantityAvailable ?? 0) > 0).length

  return (
    <section aria-labelledby="availability-heading" className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="availability-heading" className="font-semibold">
          Store availability
        </h2>
        <p className="text-sm text-ink-muted" aria-live="polite">
          In stock at {inStockCount} of {stores.length} stores
        </p>
      </div>

      <ul className="mt-4 divide-y divide-line">
        {stores.map(({ store, stock }) => {
          const available = stock?.quantityAvailable ?? 0
          const status = getStockStatus(available)
          return (
            <li key={store.id} className="flex items-center gap-3 py-3.5">
              <MapPin aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{store.city}</p>
                <p className="truncate text-xs text-ink-muted">{store.name}</p>
              </div>
              <p className={`flex shrink-0 items-center gap-2 text-sm font-medium ${statusClasses[status]}`}>
                <span aria-hidden="true" className={`size-2 rounded-full ${dotClasses[status]}`} />
                {describeStock(available)}
              </p>
            </li>
          )
        })}
      </ul>

      <p className="mt-3 text-xs text-ink-subtle">Fictional development stock levels.</p>
    </section>
  )
}
