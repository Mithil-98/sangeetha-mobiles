import { ArrowRightLeft, Bike, Car, Clock, Flame, Train, Truck } from 'lucide-react'
import { CAPABILITY_LABELS, sampleExtrasFor } from '../../config/sampleStoreExtras'
import type { LocatorStore, OpeningHours } from '../../types/stores'
import { useNow } from '../../hooks/useNow'
import { hoursStatus } from '../../utils/storeHours'
import type { StockSignals } from '../../utils/stockSignals'
import { FARE_LIMIT_KM, formatDuration, travelEstimate } from '../../utils/travelEstimate'

const CHIP = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1'
const SAMPLE = <span className="text-[#A86400]"> · sample</span>

/** "Open · closes in 4h 54m" / "Closed · opens 10:00 AM", live. */
export function HoursBadge({ hours, sample }: { hours: OpeningHours | null; sample: boolean }) {
  const now = useNow()
  const status = hoursStatus(hours, now)
  if (!status) return null
  const tone = status.open ? (status.soon ? 'text-[#A86400]' : 'text-[#208356]') : 'text-ink-muted'
  return (
    <span className={`${CHIP} bg-canvas ${tone}`}>
      <Clock aria-hidden="true" className="size-3" />
      <span className="font-medium">{status.label}</span>
      {sample && <span className="text-[#A86400]"> · sample hours</span>}
    </span>
  )
}

/** "Demo unit", "Exchange desk", "5G zone", "Service drop-off" (sample DEV- stores only). */
export function CapabilityChips({ storeCode }: { storeCode: string }) {
  const extras = sampleExtrasFor(storeCode)
  if (!extras || extras.capabilities.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-1.5" aria-label="What this store offers (sample)">
      {extras.capabilities.map((capability) => (
        <span key={capability} className={`${CHIP} border border-line bg-surface text-ink-muted`}>
          {CAPABILITY_LABELS[capability]}
        </span>
      ))}
      <span className="text-[11px] text-[#A86400]">sample</span>
    </span>
  )
}

/** Drive time, road distance, nearest transit and fare bands: all estimates. */
export function TravelLine({ store, compact = false }: { store: LocatorStore; compact?: boolean }) {
  const transit = sampleExtrasFor(store.storeCode)?.transit
  if (store.distanceKm === null && !transit) return null
  const trip = store.distanceKm !== null ? travelEstimate(store.distanceKm) : null
  const fares = trip && store.distanceKm !== null && store.distanceKm * 1.3 <= FARE_LIMIT_KM
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
      {trip && (
        <span className="inline-flex items-center gap-1">
          <Car aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          ~{formatDuration(trip.driveMinutes)} drive · ~{trip.roadKm < 10 ? trip.roadKm.toFixed(1) : Math.round(trip.roadKm)} km
        </span>
      )}
      {transit && (
        <span className="inline-flex items-center gap-1">
          <Train aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          {transit}
          {SAMPLE}
        </span>
      )}
      {fares && !compact && (
        <span className="inline-flex items-center gap-1">
          <Bike aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          Auto {trip.autoFare} · Bike {trip.bikeFare}
        </span>
      )}
      {trip && <span className="text-ink-subtle">estimates</span>}
    </span>
  )
}

/**
 * "Last 2 units", a sample restock ETA, and "more at another branch".
 * In a card the cross-branch note is plain text (the card is one button);
 * in the details panel it's a button that opens that store.
 */
export function StockSignalChips({
  signals,
  onOpenStore,
}: {
  signals: StockSignals | null
  onOpenStore?: (store: LocatorStore) => void
}) {
  if (!signals) return null
  const { urgency, restock, moreAt } = signals
  if (!urgency && !restock && !moreAt) return null
  const moreLabel = moreAt ? `More at ${moreAt.store.area ?? moreAt.store.name} (${moreAt.units})` : ''
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs">
      {urgency && (
        <span className={`${CHIP} bg-[#A86400]/10 font-semibold text-[#A86400]`}>
          <Flame aria-hidden="true" className="size-3" /> {urgency}
        </span>
      )}
      {restock && (
        <span className={`${CHIP} bg-canvas text-ink-muted`}>
          <Truck aria-hidden="true" className="size-3" /> {restock}
          {SAMPLE}
        </span>
      )}
      {moreAt &&
        (onOpenStore ? (
          <button
            type="button"
            onClick={() => onOpenStore(moreAt.store)}
            className={`${CHIP} border border-[#208356]/30 bg-[#208356]/[0.07] font-medium text-[#208356] transition hover:bg-[#208356]/[0.12]`}
          >
            <ArrowRightLeft aria-hidden="true" className="size-3" /> {moreLabel}
          </button>
        ) : (
          <span className={`${CHIP} bg-[#208356]/[0.07] font-medium text-[#208356]`}>
            <ArrowRightLeft aria-hidden="true" className="size-3" /> {moreLabel}
          </span>
        ))}
    </span>
  )
}
