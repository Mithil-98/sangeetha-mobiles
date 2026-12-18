import { useMemo, useState } from 'react'
import { CalendarClock, Check, PhoneCall, Timer } from 'lucide-react'
import type { LocatorStore } from '../../types/stores'
import { useNow } from '../../hooks/useNow'
import { formatSpan, indiaClock, todaysSpans } from '../../utils/storeHours'

/**
 * A PREVIEW of store pickup: choose a slot, see a simulated queue wait, and
 * "confirm" to get a pickup reference with a 2-hour hold countdown, or ask
 * for a callback. Everything stays in this component's state: no request is
 * sent, nothing is reserved, and stock (quantity_available) is never
 * touched. Clearly labelled as a preview throughout.
 */

interface PickupPreviewProps {
  store: LocatorStore
  /** The option being checked, e.g. "Galaxy S25 Ultra Titanium Black 256 GB" */
  itemLabel: string
  units: number
}

const SLOTS = [
  { id: 'morning', label: 'Morning', range: '10–1', start: 10 * 60, end: 13 * 60 },
  { id: 'afternoon', label: 'Afternoon', range: '1–5', start: 13 * 60, end: 17 * 60 },
  { id: 'evening', label: 'Evening', range: '5–9', start: 17 * 60, end: 21 * 60 },
] as const

type SlotId = (typeof SLOTS)[number]['id']
const HOLD_MINUTES = 120

/** A made-up, repeatable queue estimate: busier in the evening and at the weekend. */
function queueMinutes(storeId: number, slot: SlotId, day: number) {
  const base = { morning: 5, afternoon: 10, evening: 15 }[slot]
  const weekend = day === 0 || day === 6 ? 5 : 0
  return base + weekend + ((storeId * 7) % 3) * 5
}

function reference(storeCode: string) {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 5; i++) code += letters[Math.floor(Math.random() * letters.length)]
  return `PU-${storeCode.replace(/^DEV-/, '').slice(0, 3)}-${code}`
}

export function PickupPreview({ store, itemLabel, units }: PickupPreviewProps) {
  const now = useNow()
  const { day, minutes } = indiaClock(now)
  const spans = todaysSpans(store.hours, now)
  // A slot is open today if the store is open for part of it and it hasn't ended.
  const available = useMemo(
    () =>
      SLOTS.map((slot) => ({
        ...slot,
        open: minutes < slot.end && (spans.length === 0 || spans.some(([from, to]) => from < slot.end && to > slot.start)),
      })),
    [minutes, spans],
  )
  const firstOpen = available.find((slot) => slot.open)?.id ?? null
  const [chosen, setChosen] = useState<SlotId | null>(null)
  const slot = available.find((s) => s.id === (chosen ?? firstOpen)) ?? null
  const [confirmed, setConfirmed] = useState<{ ref: string; at: number; slot: string } | null>(null)
  const [callback, setCallback] = useState(false)

  if (units <= 0) return null
  const holdLeft = confirmed ? Math.max(0, HOLD_MINUTES - Math.floor((now.getTime() - confirmed.at) / 60_000)) : 0

  return (
    <div className="mt-4 rounded-2xl border border-line bg-canvas/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-sm font-semibold">
          <CalendarClock aria-hidden="true" className="size-4" strokeWidth={1.75} /> Pick up here
        </h4>
        <span className="rounded-full bg-[#A86400]/10 px-2 py-0.5 text-[11px] font-medium text-[#A86400]">
          Preview · nothing is reserved
        </span>
      </div>

      {confirmed ? (
        <div className="mt-3 text-sm" aria-live="polite">
          <p className="flex items-center gap-1.5 font-medium text-[#208356]">
            <Check aria-hidden="true" className="size-4" /> Slot noted (preview): {confirmed.slot}
          </p>
          <p className="mt-1 text-ink-muted">
            Pickup reference <span className="font-mono font-semibold text-ink">{confirmed.ref}</span>
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-ink-muted">
            <Timer aria-hidden="true" className="size-3.5" />
            {holdLeft > 0 ? `Would be held for ${formatSpan(holdLeft)} more` : 'The 2-hour hold would have ended'}
          </p>
          <p className="mt-2 text-xs text-ink-subtle">
            A preview only: no request was sent and stock wasn't changed. {itemLabel} still shows the live count.
          </p>
          <button type="button" onClick={() => setConfirmed(null)} className="mt-2 text-xs underline underline-offset-4">
            Choose another slot
          </button>
        </div>
      ) : (
        <>
          <div role="radiogroup" aria-label="Pickup slot today" className="mt-3 flex flex-wrap gap-2">
            {available.map((option) => {
              const selected = slot?.id === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!option.open}
                  onClick={() => setChosen(option.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs transition duration-300 ease-premium disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface hover:border-ink'
                  }`}
                >
                  {option.label} <span className="tabular-nums">{option.range}</span>
                </button>
              )
            })}
          </div>
          {slot ? (
            <p className="mt-2 text-xs text-ink-muted">
              ~{queueMinutes(store.id, slot.id, day)} min wait at the counter <span className="text-[#A86400]">· simulated</span>
            </p>
          ) : (
            <p className="mt-2 text-xs text-ink-muted">No slots left today.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!slot}
              onClick={() => slot && setConfirmed({ ref: reference(store.storeCode), at: Date.now(), slot: `${slot.label} ${slot.range}` })}
              className="rounded-full bg-ink px-4 py-2 text-xs font-medium text-canvas transition hover:bg-ink/85 disabled:opacity-40"
            >
              Confirm slot (preview)
            </button>
            <button
              type="button"
              onClick={() => setCallback(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium transition hover:border-ink"
            >
              <PhoneCall aria-hidden="true" className="size-3.5" /> Request callback
            </button>
          </div>
          {callback && (
            <p className="mt-2 text-xs text-ink-muted" aria-live="polite">
              Preview: a callback would be requested here. Nothing was sent and no number was collected.
            </p>
          )}
        </>
      )}
    </div>
  )
}
