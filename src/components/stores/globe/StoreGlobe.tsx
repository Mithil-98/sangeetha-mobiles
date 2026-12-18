import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { LocateFixed, Minus, Moon, Orbit, Plus, Sun } from 'lucide-react'
import type { LocatorStore } from '../../../types/stores'
import { STOCK_STYLES, formatDistance, stockText, storeKey } from '../../../utils/storeLocator'
import { GlobeScene, type GlobeBeacon, type GlobeHover, type SunMode } from './GlobeScene'
import { isNightAt, subsolarPoint } from './sunPosition'

interface StoreGlobeProps {
  stores: LocatorStore[]
  selectedKey: string | null
  stockMode: boolean
  location: { lat: number; lng: number } | null
  /** A store card hovered or focused in the list: the globe previews the trip to it. */
  previewKey?: string | null
  /** False on small touch screens until the shopper asks to explore, so page scrolling is never trapped. */
  interactive: boolean
  onSelect: (store: LocatorStore) => void
  onOrbit: () => void
  onNearest: (() => void) | null
  onFail: () => void
}

const hudButton =
  'inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md transition duration-300 ease-premium hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40'

/**
 * The 3D Earth-to-store view. Loaded on demand (its own chunk, with
 * three.js), so the store list never waits for it. The globe is a picture
 * of the list beside it: every action here can also be done from the list,
 * which is what screen readers and keyboards use.
 */
export default function StoreGlobe({
  stores,
  selectedKey,
  stockMode,
  location,
  previewKey,
  interactive,
  onSelect,
  onOrbit,
  onNearest,
  onFail,
}: StoreGlobeProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<GlobeScene | null>(null)
  const reducedMotion = Boolean(useReducedMotion())
  const [hover, setHover] = useState<GlobeHover | null>(null)
  const [sunMode, setSunMode] = useState<SunMode>('live')
  // Whether it's night in India right now (for the toggle's label); checked when the toggle renders.
  const [nightInIndia] = useState(() => isNightAt(20.5, 79, subsolarPoint()))

  // Callbacks change every render; the scene reads the latest through a ref.
  const latest = useRef({ stores, onSelect, onFail })
  useEffect(() => {
    latest.current = { stores, onSelect, onFail }
  })

  // Create the scene once per mount and free everything on unmount. In
  // development StrictMode mounts twice; dispose() releases the first
  // WebGL context completely before the second is made.
  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    let scene: GlobeScene
    try {
      scene = new GlobeScene(
        mount,
        {
          onSelect: (key) => {
            const store = latest.current.stores.find((s) => storeKey(s) === key)
            if (store) latest.current.onSelect(store)
          },
          onHover: setHover,
          onContextLost: () => latest.current.onFail(),
        },
        { reducedMotion },
      )
    } catch {
      latest.current.onFail()
      return
    }
    scene.setTooltip(tooltipRef.current)
    sceneRef.current = scene
    return () => {
      scene.dispose()
      sceneRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reduced motion is passed on below without rebuilding
  }, [])

  useEffect(() => {
    sceneRef.current?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  useEffect(() => {
    const beacons: GlobeBeacon[] = stores
      .filter((store) => store.latitude !== null && store.longitude !== null)
      .map((store) => ({
        key: storeKey(store),
        lat: Number(store.latitude),
        lng: Number(store.longitude),
        level: store.stock?.level ?? null,
      }))
    sceneRef.current?.setStores(beacons, stockMode)
  }, [stores, stockMode])

  useEffect(() => {
    sceneRef.current?.select(selectedKey)
  }, [selectedKey])

  useEffect(() => {
    sceneRef.current?.setLocation(location)
  }, [location])

  useEffect(() => {
    sceneRef.current?.setInteractive(interactive)
  }, [interactive])

  useEffect(() => {
    sceneRef.current?.setPreview(previewKey ?? null)
  }, [previewKey])

  useEffect(() => {
    sceneRef.current?.setSunMode(sunMode)
  }, [sunMode])

  const hovered = (hover?.keys ?? []).map((key) => stores.find((s) => storeKey(s) === key)).filter((s) => s !== undefined)
  const located = stores.filter((s) => s.latitude !== null).length

  return (
    <div className="absolute inset-0">
      <div
        ref={mountRef}
        role="img"
        aria-label={`3D globe showing ${located} ${located === 1 ? 'store' : 'stores'}. Choose a store from the list to fly to it.`}
        className="absolute inset-0"
      />

      {/* Hover card, moved by the scene to sit above the beacon */}
      <div
        ref={tooltipRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-10 max-w-60 rounded-2xl border border-white/15 bg-black/75 px-3.5 py-2.5 text-xs text-white opacity-0 shadow-xl backdrop-blur-md transition-opacity duration-200"
      >
        {hovered.length === 1 ? (
          <>
            <p className="font-semibold">{hovered[0].area ?? hovered[0].name}</p>
            <p className="mt-0.5 text-white/70">
              {hovered[0].city}
              {hovered[0].distanceKm !== null && ` · ${formatDistance(hovered[0].distanceKm)}`}
            </p>
            {hovered[0].stock && (
              <p className="mt-1 flex items-center gap-1.5">
                <span className={`size-1.5 rounded-full ${STOCK_STYLES[hovered[0].stock.level].dot}`} />
                {stockText(hovered[0].stock)}
              </p>
            )}
          </>
        ) : hovered.length > 1 ? (
          <>
            <p className="font-semibold">{hovered.length} stores</p>
            <p className="mt-0.5 text-white/70">{hovered.map((s) => s.area ?? s.name).join(' · ')}</p>
            <p className="mt-1 text-white/50">Click to zoom in</p>
          </>
        ) : null}
      </div>

      {/* Shorter on phones, so it never runs under the corner button. */}
      <p className="pointer-events-none absolute top-3 left-3 max-w-[calc(100%-10.5rem)] truncate rounded-full bg-black/45 px-3 py-1 text-[11px] text-white/80 backdrop-blur-md sm:max-w-[calc(100%-1.5rem)]">
        <span className="sm:hidden">Sample locations</span>
        <span className="max-sm:hidden">Sample store locations · city centres</span>
      </p>

      {stockMode && (
        <ul aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 flex gap-3 rounded-full bg-black/45 px-3 py-1.5 text-[11px] text-white/85 backdrop-blur-md max-lg:hidden">
          <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#208356]" />In stock</li>
          <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#A86400]" />Low</li>
          <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#8a8f98]" />Out</li>
        </ul>
      )}

      <div role="toolbar" aria-label="Globe controls" className="absolute bottom-3 left-3 flex gap-2">
        <button type="button" className={hudButton} onClick={() => { onOrbit(); sceneRef.current?.orbit() }} aria-label="Orbit view" title="Orbit view (Esc)">
          <Orbit className="size-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          className={hudButton}
          onClick={() => onNearest?.()}
          disabled={!onNearest}
          aria-label="Nearest store"
          title={onNearest ? 'Fly to the nearest store' : 'Use my location to find the nearest store'}
        >
          <LocateFixed className="size-4" strokeWidth={1.75} />
        </button>
        <button type="button" className={hudButton} onClick={() => sceneRef.current?.zoom(1)} aria-label="Zoom in" title="Zoom in">
          <Plus className="size-4" strokeWidth={1.75} />
        </button>
        <button type="button" className={hudButton} onClick={() => sceneRef.current?.zoom(-1)} aria-label="Zoom out" title="Zoom out">
          <Minus className="size-4" strokeWidth={1.75} />
        </button>
        {/* Live sun (by the clock, India time) or a demo night over India's city lights. */}
        <button
          type="button"
          className={`${hudButton} ${sunMode === 'night' ? 'bg-white/20' : ''}`}
          onClick={() => setSunMode((mode) => (mode === 'live' ? 'night' : 'live'))}
          aria-pressed={sunMode === 'night'}
          aria-label="Demo night over India"
          title={
            sunMode === 'night'
              ? 'Demo night · back to the live sun'
              : `Live sun (it's ${nightInIndia ? 'night' : 'day'} in India now) · show a demo night`
          }
        >
          {sunMode === 'night' ? <Sun className="size-4" strokeWidth={1.75} /> : <Moon className="size-4" strokeWidth={1.75} />}
        </button>
      </div>
    </div>
  )
}
