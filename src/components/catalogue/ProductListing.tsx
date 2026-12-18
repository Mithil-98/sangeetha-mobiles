import { useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, SlidersHorizontal } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useStores } from '../../hooks/useCatalogue'
import type { Product } from '../../types/catalogue'
import type { Facets } from '../../types/search'
import type { CatalogueFilters, FilteredProduct } from '../../utils/catalogueFilters'
import {
  applyFilters,
  clearedFilters,
  countActiveFilters,
  filtersFromSearchParams,
  filtersToSearchParams,
  getBrandFilterOptions,
  getColourFilterOptions,
  getStorageFilterOptions,
  storeLabels,
  storesWithStock,
} from '../../utils/catalogueFilters'
import { easePremium } from '../../utils/motion'
import { CompareToggle } from '../compare/CompareToggle'
import { ProductCard } from '../product/ProductCard'
import { ProductCardSkeleton } from '../product/ProductCardSkeleton'
import { QuickView } from '../product/QuickView'
import { ErrorState } from '../ui/ErrorState'
import { FilterPanel } from './FilterPanel'
import { SortSelect } from './SortSelect'

interface ProductListingProps {
  products: Product[]
  isPending: boolean
  isError: boolean
  onRetry: () => void
  /** Address parts to keep when filters change, e.g. the search text "q". */
  keepParams?: string[]
  /** Name for the default sort order, e.g. "Best match" for search results. */
  defaultSortLabel?: string
  /** Adds a Quick view button to each card */
  quickView?: boolean
  /** Live filter counts from search */
  facets?: Facets | null
  /** Draws each card instead of the standard product card */
  renderCard?: (result: FilteredProduct, index: number, openQuickView: (slug: string, colour?: string) => void) => ReactNode
  /** Phones hidden for this visit */
  hiddenSlugs?: Set<string>
  /** Extra controls beside the sort menu */
  toolbar?: ReactNode
  /** Extra help when the filters leave nothing, e.g. one-tap ways out */
  emptyFiltersHelp?: ReactNode
  /** What the items are called: ["phone", "phones"] (default) or ["accessory", "accessories"] */
  noun?: [string, string]
}

/**
 * Filters (a sidebar on desktop, a panel on phones), sorting and the grid of
 * product cards. Filters live in the page address, so they survive a
 * refresh, work with the Back button and can be shared as a link.
 */
export function ProductListing({
  products,
  isPending,
  isError,
  onRetry,
  keepParams = [],
  defaultSortLabel,
  quickView = false,
  facets,
  renderCard,
  hiddenSlugs,
  toolbar,
  emptyFiltersHelp,
  noun = ['phone', 'phones'],
}: ProductListingProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [quickViewOf, setQuickViewOf] = useState<{ slug: string; colour?: string } | null>(null)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  // Filter options are built from whatever products are being listed.
  const brandOptions = getBrandFilterOptions(products)
  const storageOptions = getStorageFilterOptions(products)
  const colourOptions = getColourFilterOptions(products)
  const stores = useStores()
  const storeOptions = storeLabels(stores.data ?? [])

  // The URL is the single source of truth for filters and sorting.
  const filters = filtersFromSearchParams(searchParams)
  const results = applyFilters(products, filters).filter((result) => !hiddenSlugs?.has(result.product.slug))
  const activeCount = countActiveFilters(filters)

  const updateFilters = (next: CatalogueFilters) => {
    const params = filtersToSearchParams(next)
    for (const key of keepParams) {
      const value = searchParams.get(key)
      if (value !== null) params.set(key, value)
    }
    // replace: filter clicks don't fill up the Back button history
    setSearchParams(params, { replace: true, preventScrollReset: true })
  }

  const clearFilters = () => updateFilters(clearedFilters(filters))

  const filterPanel = (
    <FilterPanel
      filters={filters}
      brandOptions={brandOptions}
      storageOptions={storageOptions}
      colourOptions={colourOptions}
      storeOptions={storeOptions}
      onChange={updateFilters}
      facets={facets}
    />
  )

  return (
    <div className="mt-12 grid gap-10 lg:grid-cols-[17rem_1fr] [&>*]:min-w-0">
      {/* Desktop: filters always visible in a sticky sidebar */}
      <aside aria-label="Filters" className="hidden lg:block">
        {/* Scrolls on its own when the filters are taller than the window */}
        <div className="sticky top-24 -mx-2 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain px-2 pb-6">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="font-semibold">Filters</h2>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
              >
                Clear all
              </button>
            )}
          </div>
          {filterPanel}
        </div>
      </aside>

      <section aria-label="Results">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <p className="text-sm text-ink-muted" aria-live="polite">
            {isPending
              ? `Loading ${noun[1]}…`
              : `${results.length} ${results.length === 1 ? noun[0] : noun[1]}`}
          </p>
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            {toolbar}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((open) => !open)}
              aria-expanded={mobileFiltersOpen}
              aria-controls="mobile-filters"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium transition duration-300 ease-premium hover:border-ink lg:hidden"
            >
              <SlidersHorizontal className="size-4" />
              Filters
              {activeCount > 0 && (
                <span className="flex size-5 items-center justify-center rounded-full bg-ink text-[11px] text-canvas">
                  {activeCount}
                </span>
              )}
            </button>
            <SortSelect
                value={filters.sort}
                onChange={(sort) => updateFilters({ ...filters, sort })}
                defaultLabel={defaultSortLabel}
              />
          </div>
        </div>

        {/* Mobile and tablet: filters open in a panel above the results */}
        <AnimatePresence initial={false}>
          {mobileFiltersOpen && (
            <motion.div
              id="mobile-filters"
              className="overflow-hidden lg:hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: easePremium }}
            >
              <div className="border-b border-line py-6">
                {filterPanel}
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-2 text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isError ? (
          <div className="mt-8">
            <ErrorState message={`We couldn't load the ${noun[1]}.`} onRetry={onRetry} />
          </div>
        ) : isPending ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
            {Array.from({ length: 3 }, (_, index) => (
              <ProductCardSkeleton key={index} />
            ))}
          </div>
        ) : results.length > 0 ? (
          <motion.ul layout className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {results.map(({ product, matchingVariants, startingPrice, soldOut }, index) => (
                <motion.li
                  key={product.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.4, ease: easePremium }}
                >
                  {renderCard ? (
                    renderCard(
                      { product, matchingVariants, startingPrice, soldOut },
                      index,
                      (slug, colour) => setQuickViewOf({ slug, colour }),
                    )
                  ) : (
                  <ProductCard
                    product={product}
                    startingPrice={startingPrice}
                    variants={matchingVariants}
                    live
                    storeLabels={storeOptions}
                    action={(chosen) => (
                      <div className="pointer-events-none flex flex-wrap justify-end gap-2 [&>*]:pointer-events-auto">
                        {quickView && (
                          <button
                            type="button"
                            aria-label={`Quick view of ${product.brand} ${product.name}`}
                            aria-haspopup="dialog"
                            onClick={() =>
                              setQuickViewOf({
                                slug: product.slug,
                                // The colour the card is showing
                                colour: chosen?.colorName ?? undefined,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-ink shadow-sm ring-1 ring-black/10 backdrop-blur-md transition duration-300 ease-premium hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                          >
                            <Eye aria-hidden="true" className="size-3.5" strokeWidth={2} />
                            Quick view
                          </button>
                        )}
                        <CompareToggle
                          item={{
                            slug: product.slug,
                            brand: product.brand,
                            name: product.name,
                            colorHex: chosen?.colorHex ?? matchingVariants[0]?.colorHex ?? product.variants[0]?.colorHex ?? null,
                          }}
                        />
                      </div>
                    )}
                    storeStock={
                      storeOptions.size
                        ? { stores: storesWithStock(matchingVariants, storeOptions), total: storeOptions.size }
                        : undefined
                    }
                    displayColour={
                      filters.colours.length
                        ? (matchingVariants[0].colorName ?? undefined)
                        : undefined
                    }
                  />
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        ) : (
          <div className="mt-8 rounded-3xl border border-line bg-surface px-6 py-16 text-center">
            <h2 className="text-xl font-semibold tracking-tight">No {noun[1]} match these filters</h2>
            <p className="mt-2 text-ink-muted">Try removing a filter to see more results.</p>
            {emptyFiltersHelp}
            <button
              type="button"
              onClick={clearFilters}
              className="mt-6 rounded-full bg-ink px-6 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
            >
              Clear all filters
            </button>
          </div>
        )}

        <p className="mt-8 text-xs text-ink-subtle">
          Sample development catalogue. Prices are illustrative only.
        </p>
      </section>

      <AnimatePresence>
        {quickViewOf && (
          <QuickView
            key={quickViewOf.slug}
            slug={quickViewOf.slug}
            colour={quickViewOf.colour}
            onClose={() => setQuickViewOf(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
