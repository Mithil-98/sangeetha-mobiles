import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { MapPin, RotateCw, Search, Store as StoreIcon, X } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { FilterChip } from '../components/catalogue/FilterChip'
import { LocationControl, type ShopperLocation } from '../components/stores/LocationControl'
import { StockChecker } from '../components/stores/StockChecker'
import { StoreCard } from '../components/stores/StoreCard'
import { StoreDetailPanel } from '../components/stores/StoreDetailPanel'
import { useProducts } from '../hooks/useCatalogue'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { useLocatorStores, useStoreDetail } from '../hooks/useStoreLocator'
import type { LocatorStore } from '../types/stores'
import { SKU_PATTERN, cityCounts, storeKey } from '../utils/storeLocator'

const TYPING_PAUSE_MS = 200

/**
 * The store locator: search stores, check a phone's live stock at each one,
 * sort by distance, and open a store's details. Everything that matters is
 * in the page address (?q=&city=&sku=&in_stock=&open=&store=), so it can be
 * shared; the shopper's location never is.
 */
export function StoresPage() {
  const [params, setParams] = useSearchParams()
  const urlQuery = params.get('q') ?? ''
  const city = params.get('city')
  const skuParam = params.get('sku')
  const sku = skuParam && SKU_PATTERN.test(skuParam) ? skuParam.toUpperCase() : null
  const inStockOnly = params.get('in_stock') === '1' && Boolean(sku)
  const openOnly = params.get('open') === '1'
  const selectedKey = params.get('store')?.toLowerCase() ?? null

  const [typed, setTyped] = useState(urlQuery)
  const debounced = useDebouncedValue(typed, TYPING_PAUSE_MS)
  const [location, setLocation] = useState<ShopperLocation | null>(null)
  const [mobileTab, setMobileTab] = useState<'list' | 'details'>(selectedKey ? 'details' : 'list')
  const cardRefs = useRef(new Map<string, HTMLButtonElement>())

  const update = (changes: Record<string, string | null>, push = false) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: !push, preventScrollReset: true })
  }

  // The search box writes to the address after a short pause in typing.
  useEffect(() => {
    if (debounced.trim() !== urlQuery) update({ q: debounced.trim() || null })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the typing settles
  }, [debounced])

  const query = {
    q: urlQuery || undefined,
    sku: sku ?? undefined,
    lat: location?.lat,
    lng: location?.lng,
    sort: location ? ('distance' as const) : sku ? ('stock' as const) : undefined,
  }
  const stores = useLocatorStores(query)
  const products = useProducts('smartphones')
  const all = stores.data ?? []
  const cities = cityCounts(all)
  const hasHours = all.some((store) => store.hours !== null)
  const anyHoursSample = all.some((store) => store.hoursAreSample)

  const visible = all.filter(
    (store) =>
      (!city || store.city.toLowerCase() === city.toLowerCase()) &&
      (!inStockOnly || (store.stock?.units ?? 0) > 0) &&
      (!openOnly || store.openNow === true),
  )
  const inStockCount = all.filter(
    (store) => (!city || store.city.toLowerCase() === city.toLowerCase()) && (store.stock?.units ?? 0) > 0,
  ).length
  const summary = sku && stores.data ? { inStock: all.filter((s) => (s.stock?.units ?? 0) > 0).length, total: all.length } : null

  const listed = all.find((store) => storeKey(store) === selectedKey) ?? null
  const detail = useStoreDetail(selectedKey, query)
  const selected: LocatorStore | null = listed ?? detail.data ?? null

  const select = (store: LocatorStore) => {
    update({ store: storeKey(store) }, true)
    setMobileTab('details')
  }
  const closeDetail = () => {
    const key = selectedKey
    update({ store: null })
    setMobileTab('list')
    if (key) window.requestAnimationFrame(() => cardRefs.current.get(key)?.focus())
  }

  // Escape closes the store's details (unless typing in a box).
  useEffect(() => {
    if (!selectedKey) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const target = event.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      closeDetail()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Up and down arrows move between store cards; Enter opens one.
  const onCardKey = (index: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const next = visible[(index + (event.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length]
    if (next) cardRefs.current.get(storeKey(next))?.focus()
  }

  const clearFilters = () => {
    setTyped('')
    update({ q: null, city: null, in_stock: null, open: null })
  }

  const list = (
    <section aria-labelledby="store-list-heading">
      <div className="flex items-center justify-between gap-3">
        <h2 id="store-list-heading" className="text-sm font-semibold">
          {stores.isPending ? 'Loading stores…' : `${visible.length} ${visible.length === 1 ? 'store' : 'stores'}`}
        </h2>
        {location && <span className="text-xs text-ink-muted">Nearest first</span>}
        {!location && sku && <span className="text-xs text-ink-muted">Most stock first</span>}
      </div>
      {stores.isError ? (
        <div role="alert" className="mt-4 rounded-3xl border border-line bg-surface px-5 py-10 text-center">
          <p className="font-medium">Stores didn't load</p>
          <button
            type="button"
            onClick={() => stores.refetch()}
            className="mt-3 inline-flex items-center gap-1.5 text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
          >
            <RotateCw aria-hidden="true" className="size-3.5" /> Try again
          </button>
        </div>
      ) : stores.isPending ? (
        <div aria-busy="true" className="mt-4 space-y-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="skeleton h-28 rounded-3xl border border-line bg-surface" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-4 rounded-3xl border border-line bg-surface px-5 py-10 text-center">
          <p className="font-medium">No stores match</p>
          <p className="mt-1 text-sm text-ink-muted">
            {inStockOnly ? 'No store has this option in stock right now.' : 'Try another city, area or PIN code.'}
          </p>
          <button type="button" onClick={clearFilters} className="mt-4 rounded-full bg-ink px-5 py-2 text-sm font-medium text-canvas">
            Clear search and filters
          </button>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((store, index) => (
            <li key={store.id}>
              <StoreCard
                ref={(element) => {
                  if (element) cardRefs.current.set(storeKey(store), element)
                  else cardRefs.current.delete(storeKey(store))
                }}
                store={store}
                selected={storeKey(store) === selectedKey}
                onSelect={() => select(store)}
                onKeyDown={onCardKey(index)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  const details = selected ? (
    <StoreDetailPanel
      store={selected}
      detail={detail.data}
      detailError={detail.isError}
      onRetry={() => detail.refetch()}
      sku={sku}
      onClose={closeDetail}
    />
  ) : selectedKey && detail.isError ? (
    <div role="alert" className="rounded-3xl border border-line bg-surface px-5 py-10 text-center">
      <p className="font-medium">That store wasn't found</p>
      <button type="button" onClick={closeDetail} className="mt-3 text-sm underline underline-offset-4">
        Back to all stores
      </button>
    </div>
  ) : (
    <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-dashed border-line px-6 py-12 text-center text-ink-muted">
      <StoreIcon aria-hidden="true" className="size-6" strokeWidth={1.5} />
      <p className="mt-3 text-sm">Choose a store to see its address, hours and live stock.</p>
    </div>
  )

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Find a store" />
      <header className="max-w-3xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Stores</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-6xl">Find a store</h1>
        <p className="mt-4 text-lg text-ink-muted">Live stock at every store, and the quickest way there.</p>
        <p className="mt-2 text-xs text-ink-subtle">
          The stores listed are fictional development samples, not real Sangeetha Mobiles locations.
        </p>
      </header>

      <div className="mt-10 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="flex h-12 items-center gap-2.5 rounded-2xl border border-line bg-surface px-4 focus-within:border-ink">
            <Search aria-hidden="true" className="size-4 shrink-0 text-ink-muted" strokeWidth={1.75} />
            <label htmlFor="store-search" className="sr-only">
              Search stores by name, area, city or PIN code
            </label>
            <input
              id="store-search"
              type="search"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder="Store, area, city or PIN code"
              maxLength={100}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-muted"
            />
            {typed && (
              <button type="button" onClick={() => setTyped('')} aria-label="Clear store search" className="text-ink-muted hover:text-ink">
                <X className="size-4" />
              </button>
            )}
          </div>
          <LocationControl
            location={location}
            onLocate={setLocation}
            cities={cities.map((item) => item.city)}
            onCity={(name) => update({ city: name })}
            onPin={(pin) => setTyped(pin)}
          />
        </div>
        <StockChecker
          products={products.data ?? []}
          sku={sku}
          onChange={(next) => update({ sku: next, in_stock: next ? params.get('in_stock') : null })}
          summary={summary}
        />
      </div>

      <div role="group" aria-label="Filters" className="mt-6 flex flex-wrap items-center gap-2">
        {cities.map(({ city: name, count }) => (
          <FilterChip
            key={name}
            selected={city?.toLowerCase() === name.toLowerCase()}
            onClick={() => update({ city: city?.toLowerCase() === name.toLowerCase() ? null : name })}
            count={count}
            unit={['store', 'stores']}
          >
            <MapPin aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
            {name}
          </FilterChip>
        ))}
        {sku && (
          <FilterChip selected={inStockOnly} onClick={() => update({ in_stock: inStockOnly ? null : '1' })} count={inStockCount} unit={['store', 'stores']}>
            Has stock
          </FilterChip>
        )}
        {hasHours && (
          <FilterChip
            selected={openOnly}
            onClick={() => update({ open: openOnly ? null : '1' })}
            count={all.filter((store) => store.openNow === true).length}
            unit={['store', 'stores']}
          >
            Open now
            {anyHoursSample && <span className="text-[11px] text-[#A86400]">sample hours</span>}
          </FilterChip>
        )}
      </div>

      {/* Phones and tablets: a list or the chosen store's details, one at a time */}
      <div role="tablist" aria-label="Store view" className="mt-6 inline-flex rounded-full border border-line bg-surface p-1 text-sm lg:hidden">
        {(['list', 'details'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobileTab === tab}
            onClick={() => setMobileTab(tab)}
            className={`rounded-full px-4 py-1.5 transition duration-300 ease-premium ${
              mobileTab === tab ? 'bg-ink text-canvas' : 'text-ink-muted'
            }`}
          >
            {tab === 'list' ? 'Stores' : 'Details'}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-8 lg:mt-10 lg:grid-cols-[minmax(0,26rem)_1fr]">
        <div className={mobileTab === 'list' ? '' : 'max-lg:hidden'}>{list}</div>
        <div className={mobileTab === 'details' ? '' : 'max-lg:hidden'}>
          <div className="lg:sticky lg:top-24">{details}</div>
        </div>
      </div>
    </Container>
  )
}
