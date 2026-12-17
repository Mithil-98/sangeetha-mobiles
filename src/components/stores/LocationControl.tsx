import { useState } from 'react'
import { LocateFixed, Loader2, X } from 'lucide-react'

export interface ShopperLocation {
  lat: number
  lng: number
}

interface LocationControlProps {
  location: ShopperLocation | null
  onLocate: (location: ShopperLocation | null) => void
  /** Cities that have stores, offered when location can't be used */
  cities: string[]
  onCity: (city: string) => void
  onPin: (pin: string) => void
}

type State = { kind: 'idle' } | { kind: 'locating' } | { kind: 'failed'; message: string }

/**
 * "Use my location" with the browser's own Geolocation. The position stays in
 * this page: it's sent only to work out distances for this request, never
 * stored, logged or put in the page address.
 */
export function LocationControl({ location, onLocate, cities, onCity, onPin }: LocationControlProps) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [pin, setPin] = useState('')
  const supported = typeof navigator !== 'undefined' && 'geolocation' in navigator

  const locate = () => {
    if (!supported) {
      setState({ kind: 'failed', message: "This browser can't share your location." })
      return
    }
    setState({ kind: 'locating' })
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setState({ kind: 'idle' })
        onLocate({ lat: position.coords.latitude, lng: position.coords.longitude })
      },
      (error) => {
        setState({
          kind: 'failed',
          message:
            error.code === error.PERMISSION_DENIED
              ? 'Location is turned off for this site.'
              : "Your location couldn't be found right now.",
        })
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {location ? (
          <button
            type="button"
            onClick={() => onLocate(null)}
            className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
          >
            <LocateFixed aria-hidden="true" className="size-4" /> Sorted by distance
            <X aria-hidden="true" className="size-3.5" />
            <span className="sr-only">(stop using my location)</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={locate}
            disabled={state.kind === 'locating'}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium transition duration-300 ease-premium hover:border-ink disabled:opacity-60"
          >
            {state.kind === 'locating' ? (
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <LocateFixed aria-hidden="true" className="size-4" />
            )}
            {state.kind === 'locating' ? 'Finding you…' : 'Use my location'}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-subtle">
        Your location is used only to sort stores by distance, for this page. It isn't saved or shared.
      </p>
      {state.kind === 'failed' && (
        <div role="status" className="mt-3 rounded-2xl bg-canvas p-3 text-sm">
          <p>{state.message} Choose a city or type a PIN code instead:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {cities.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => {
                  setState({ kind: 'idle' })
                  onCity(city)
                }}
                className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs hover:border-ink"
              >
                {city}
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (/^[1-9][0-9]{2,5}$/.test(pin)) {
                setState({ kind: 'idle' })
                onPin(pin)
              }
            }}
          >
            <label className="sr-only" htmlFor="pin-fallback">
              PIN code
            </label>
            <input
              id="pin-fallback"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
              placeholder="PIN code"
              className="h-9 w-32 rounded-full border border-line bg-surface px-3 text-sm"
            />
            <button type="submit" className="rounded-full bg-ink px-3 text-xs font-medium text-canvas">
              Search
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
