import { MapPin } from 'lucide-react'
import type { StoreStock } from '../../types/catalogue'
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

interface StoreAvailabilityProps {
  stores: StoreStock[] | undefined
  isPending: boolean
  isError: boolean
}

/** Stock of the selected variant in each store. */
export function StoreAvailability({ stores, isPending, isError }: StoreAvailabilityProps) {
  const inStockCount = stores?.filter((entry) => entry.quantityAvailable > 0).length ?? 0

  return (
    <section aria-labelledby="availability-heading" className="rounded-3xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="availability-heading" className="font-semibold">
          Store availability
        </h2>
        <p className="text-sm text-ink-muted" aria-live="polite">
          {stores && `In stock at ${inStockCount} of ${stores.length} stores`}
        </p>
      </div>

      {isError && (
        <p className="mt-4 text-sm text-ink-muted">Stock information is unavailable right now.</p>
      )}

      <ul className="mt-4 divide-y divide-line" aria-busy={isPending}>
        {isPending &&
          Array.from({ length: 3 }, (_, index) => (
            <li key={index} aria-hidden="true" className="flex animate-pulse items-center gap-3 py-3.5">
              <span className="h-8 flex-1 rounded-xl bg-canvas" />
              <span className="h-4 w-20 rounded-full bg-line" />
            </li>
          ))}
        {stores?.map(({ store, quantityAvailable: available }) => {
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

      <p className="mt-3 text-xs text-ink-subtle">Live from the development database. Fictional stock levels.</p>
    </section>
  )
}
