import { forwardRef, type KeyboardEvent } from 'react'
import { Clock, MapPin, Navigation } from 'lucide-react'
import type { LocatorStore } from '../../types/stores'
import { STOCK_STYLES, formatDistance, stockText } from '../../utils/storeLocator'

interface StoreCardProps {
  store: LocatorStore
  selected: boolean
  onSelect: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

/** One store in the list. A button: Enter or a click selects it. */
export const StoreCard = forwardRef<HTMLButtonElement, StoreCardProps>(function StoreCard(
  { store, selected, onSelect, onKeyDown },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={`w-full rounded-3xl border p-4 text-left transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
        selected ? 'border-ink bg-surface shadow-[0_12px_32px_-20px_rgba(0,0,0,0.35)]' : 'border-line bg-surface hover:border-ink/40'
      }`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block font-semibold tracking-tight">{store.area ?? store.name}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-muted">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.75} />
            {store.city}, {store.state}
          </span>
        </span>
        {store.distanceKm !== null && (
          <span className="flex shrink-0 items-center gap-1 text-sm tabular-nums text-ink-muted">
            <Navigation aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
            {formatDistance(store.distanceKm)}
          </span>
        )}
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {store.stock && (
          <span className={`inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1 font-medium ${STOCK_STYLES[store.stock.level].text}`}>
            <span aria-hidden="true" className={`size-2 rounded-full ${STOCK_STYLES[store.stock.level].dot}`} />
            {stockText(store.stock)}
          </span>
        )}
        {store.openNow !== null && (
          <span className="inline-flex items-center gap-1 rounded-full bg-canvas px-2.5 py-1 text-ink-muted">
            <Clock aria-hidden="true" className="size-3" />
            {store.openNow ? 'Open now' : 'Closed now'}
            {store.hoursAreSample && <span className="text-[#A86400]"> · sample hours</span>}
          </span>
        )}
        {store.isSample && <span className="rounded-full bg-canvas px-2.5 py-1 text-ink-subtle">Sample store</span>}
      </span>
    </button>
  )
})
