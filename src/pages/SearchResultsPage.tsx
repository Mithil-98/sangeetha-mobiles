import { useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Activity, Eye, Search, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { ProductCard } from '../components/product/ProductCard'
import { Reveal } from '../components/ui/Reveal'
import { PageTitle } from '../components/PageTitle'
import { SmartNote, UnderstoodChips } from '../components/search/UnderstoodChips'
import {
  BreakerChips,
  ComboCards,
  InstantAnswerCards,
  ModeToggle,
  PriceViewChips,
  ShareShortlist,
  UpgradeBanner,
} from '../components/search/SearchExtras'
import { SearchResultCard } from '../components/search/SearchResultCard'
import { ProductListing } from '../components/catalogue/ProductListing'
import { QuickView } from '../components/product/QuickView'
import { Container } from '../components/layout/Container'
import { ButtonLink } from '../components/ui/ButtonLink'
import { searchDevTools } from '../config/devTools'
import { useSearch } from '../context/searchContext'
import { useCompare } from '../hooks/useCompare'
import { useHiddenResults } from '../hooks/useHiddenResults'
import { searchEventIdFor, useSearchResults } from '../hooks/useSearch'
import { useStores } from '../hooks/useCatalogue'
import { logSearchClick } from '../services/searchService'
import { replaceCompare } from '../store/compareStore'
import type { Product, ProductVariant } from '../types/catalogue'
import type { MatchInfo } from '../types/search'
import { applyFilters, filtersFromSearchParams, storeLabels } from '../utils/catalogueFilters'
import { formatPrice } from '../utils/formatPrice'
import { SAMPLE_LABEL, monthlyPrice, readPriceView } from '../utils/pricingSamples'
import type { PriceView } from '../utils/pricingSamples'
import { fullProductName } from '../utils/productName'
import { relaxationHref, sharedCompareSlugs, shortlistSummary, shortlistUrl } from '../utils/searchUrl'
import { isAccessory } from '../utils/specs'

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = (searchParams.get('q') ?? '').trim().slice(0, 100)
  const mode = searchParams.get('mode') === 'strict' ? 'strict' : 'smart'
  const xray = searchDevTools && searchParams.get('xray') === '1'
  const { openSearch } = useSearch()
  const results = useSearchResults({
    q: query,
    mode,
    brand: searchParams.get('brand') ?? undefined,
    storage: searchParams.get('storage') ?? undefined,
    colour: searchParams.get('colour') ?? undefined,
    price: searchParams.get('price') ?? undefined,
    stock: searchParams.get('stock') ?? undefined,
    store: searchParams.get('store') ?? undefined,
    xray,
  })
  const data = results.data
  const stores = useStores()
  const labels = storeLabels(stores.data ?? [])
  const compare = useCompare()
  const { hidden, hide, showAll } = useHiddenResults()
  const [announcement, setAnnouncement] = useState('')
  const [nearQuickView, setNearQuickView] = useState<{ slug: string; colour?: string } | null>(null)

  const corrected = data?.correctedQuery ?? null
  const normalized = data?.normalizedQuery ?? null
  const products = data?.products ?? []
  const understood = data?.understood ?? []
  const priceHint = data?.priceHint ?? null
  const relaxations = data?.relaxations ?? []
  const recommended = data?.recommended ?? []
  const relaxedMatches = data?.relaxedMatches ?? []
  const combos = data?.combos ?? []
  const isCombo = data?.special === 'combo'
  const nothingFound = !results.isPending && !results.isError && products.length === 0 && !isCombo
  // A price typed as "/month" or "with exchange" shows that view by default.
  const priceView: PriceView = searchParams.has('view')
    ? readPriceView(searchParams.get('view'))
    : (data?.effectivePrice?.basis ?? 'price')
  // "Cheapest black phone" comes back cheapest first: name the order that way.
  const sortLabel = understood.find((part) => part.kind === 'sort')?.label ?? 'Best match'
  const hiddenHere = products.filter((product) => hidden.has(product.slug)).length
  const shared = sharedCompareSlugs(searchParams)
  const sharedNotLoaded = shared.length > 0 && shared.join(',') !== compare.items.map((item) => item.slug).join(',')

  const setParam = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams)
    if (value === null) params.delete(key)
    else params.set(key, value)
    setSearchParams(params, { replace: true, preventScrollReset: true })
  }

  // Taking a chip out keeps any filters chosen on this page.
  const searchWithout = (text: string) => {
    const params = new URLSearchParams(searchParams)
    if (text) params.set('q', text)
    else params.delete('q')
    const rest = params.toString()
    return rest ? `/search?${rest}` : '/search'
  }
  const strictHref = (text: string) => {
    const params = new URLSearchParams(searchParams)
    params.set('q', text)
    params.set('mode', 'strict')
    return `/search?${params}`
  }

  const openResult = (slug: string, variant: ProductVariant, position: number) =>
    logSearchClick({
      searchEventId: searchEventIdFor({ q: query, mode }),
      query,
      normalizedQuery: normalized,
      slug,
      sku: variant.sku,
      position,
    })

  const hideResult = (slug: string, name: string) => {
    hide(slug)
    setAnnouncement(`Hid ${name} for this visit.`)
  }

  const loadShared = () => {
    const known = [...products, ...relaxedMatches.map((match) => match.product)]
    const items = shared.flatMap((slug) => {
      const product = known.find((item) => item.slug === slug)
      return product
        ? [{ slug, brand: product.brand, name: product.name, colorHex: product.variants[0]?.colorHex ?? null }]
        : []
    })
    replaceCompare(items, `Loaded ${items.length} shared phones to compare.`)
  }

  const buildShortlist = () => {
    const visible = applyFilters(products, filtersFromSearchParams(searchParams)).filter((r) => !hidden.has(r.product.slug))
    return {
      url: shortlistUrl(window.location.origin, searchParams, compare.items.map((item) => item.slug)),
      summary: shortlistSummary(
        searchParams,
        visible.length,
        compare.items.map((item) => fullProductName(item.brand, item.name)),
      ),
    }
  }

  const cardFor = (
    product: Product,
    variants: ProductVariant[],
    position: number,
    info: MatchInfo | undefined,
    openQuickView: (slug: string, colour?: string) => void,
  ) => (
    <SearchResultCard
      product={product}
      variants={variants}
      priceView={priceView}
      matchInfo={info}
      storeLabels={labels}
      onQuickView={(colour) => openQuickView(product.slug, colour)}
      onDismiss={() => hideResult(product.slug, fullProductName(product.brand, product.name))}
      onOpen={(variant) => openResult(product.slug, variant, position)}
      onAnnounce={setAnnouncement}
    />
  )

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title={query ? `Search: ${query}` : 'Search'} />
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <header className="max-w-3xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Search</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight break-words max-[22rem]:text-3xl sm:text-6xl">
          {query ? <>Results for “{query}”</> : 'Search the store'}
        </h1>
        {corrected && (
          <p className="mt-4 flex items-start gap-2 text-lg text-ink-muted">
            <Sparkles aria-hidden="true" className="mt-1.5 size-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 break-words">
              Showing results for <strong className="font-semibold text-ink">{corrected}</strong>.{' '}
              <Link to={strictHref(query)} replace className="text-base underline underline-offset-4 hover:text-ink">
                Search instead for “{query}”
              </Link>
            </span>
          </p>
        )}
        {!corrected && normalized && (
          <p className="mt-4 flex items-start gap-2 text-base text-ink-muted">
            <Sparkles aria-hidden="true" className="mt-1 size-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 break-words">
              Read as <strong className="font-semibold text-ink">“{normalized}”</strong>.{' '}
              <Link to={strictHref(query)} replace className="underline underline-offset-4 hover:text-ink">
                Search exactly as typed
              </Link>
            </span>
          </p>
        )}
        {data?.upgradeFrom && <UpgradeBanner from={data.upgradeFrom} />}
        {understood.length > 0 && (
          <div className="mt-5">
            <p className="sr-only">Understood from your search:</p>
            <UnderstoodChips parts={understood} linkTo={searchWithout} />
          </div>
        )}
        <SmartNote note={data?.note} className="mt-4 max-w-xl text-base" />
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openSearch}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium transition duration-300 ease-premium hover:border-ink"
          >
            <Search className="size-4" strokeWidth={1.75} />
            {query ? 'Search again' : 'Open search'}
          </button>
          {query && <ModeToggle mode={mode} onChange={(next) => setParam('mode', next === 'strict' ? 'strict' : null)} />}
          {query && !nothingFound && <ShareShortlist build={buildShortlist} />}
        </div>
        {xray && data?.queryTimeMs != null && (
          <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-xs text-ink-muted">
            <Activity aria-hidden="true" className="size-3.5" /> X-ray · query took {data.queryTimeMs.toFixed(1)} ms
          </p>
        )}
      </header>

      {sharedNotLoaded && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-surface px-5 py-4 text-sm">
          <p>This shared shortlist compares {shared.length} phones.</p>
          <button
            type="button"
            onClick={loadShared}
            className="rounded-full bg-ink px-4 py-2 text-xs font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
          >
            Load into compare
          </button>
        </div>
      )}

      {data?.instantAnswers && data.instantAnswers.length > 0 && (
        <section aria-label="Quick answers" className="mt-10">
          <InstantAnswerCards answers={data.instantAnswers} />
        </section>
      )}

      {query && isCombo && (
        <section aria-labelledby="combos-heading" className="mt-12">
          <h2 id="combos-heading" className="text-2xl font-semibold tracking-tight">
            {combos.length
              ? `${combos.length} ${combos.length === 1 ? 'set' : 'sets'} of ${data?.comboSize} phones within ${formatPrice(data?.comboBudget ?? 0)}`
              : 'No set fits that budget'}
          </h2>
          <p className="mt-2 text-sm text-ink-muted">
            Each set has {data?.comboSize} different phones at their cheapest matching option. Real catalogue prices, closest to your budget first.
          </p>
          <div className="mt-6">
            <ComboCards combos={combos} budget={data?.comboBudget ?? null} />
          </div>
        </section>
      )}

      {!query || isCombo ? null : nothingFound ? (
        <div className="mt-12 rounded-3xl border border-line bg-surface px-6 py-16 text-center">
          <h2 className="text-xl font-semibold tracking-tight break-words">
            {understood.length ? 'No phones match all of that' : <>No phones match “{query}”</>}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-ink-muted">
            {priceHint !== null && data?.effectivePrice?.basis === 'monthly'
              ? `Nothing fits that sample EMI. The lowest price for the rest of your search is ${formatPrice(priceHint)}, about ${formatPrice(monthlyPrice(priceHint))}/month as a sample EMI.`
              : priceHint !== null
              ? `Nothing is that low right now. The lowest price for the rest of your search is ${formatPrice(priceHint)}.`
              : relaxations.length
                ? 'One change would find phones:'
                : understood.length
                  ? 'Try removing one of the parts above.'
                  : data?.instantAnswers?.length
                    ? 'There is a quick answer above.'
                    : 'Try a brand or model name, like Galaxy or iPhone.'}
          </p>
          <BreakerChips relaxations={relaxations} hrefFor={(relaxation) => relaxationHref(searchParams, relaxation)} />
          {data?.effectivePrice && <p className="mt-3 text-xs text-[#A86400]">{data.effectivePrice.label}. {SAMPLE_LABEL}.</p>}
          {mode === 'strict' && (
            <p className="mt-4 text-sm text-ink-muted">
              Strict mode searches exactly what you typed.{' '}
              <button type="button" onClick={() => setParam('mode', null)} className="underline underline-offset-4">
                Try Smart mode
              </button>
            </p>
          )}
          <ButtonLink to="/smartphones" className="mt-6">
            Browse all smartphones
          </ButtonLink>
        </div>
      ) : null}

      {query && nothingFound && recommended.length > 0 && (
        <section aria-labelledby="recommended-heading" className="mt-14">
          <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">You might like</p>
          <h2 id="recommended-heading" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            {data?.recommendedReason}
          </h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {recommended.map((product, index) => (
              <li key={product.id}>
                <Reveal delay={index * 0.06}>
                  <ProductCard product={product} />
                </Reveal>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!query || nothingFound || isCombo ? null : (
        <ProductListing
          products={products}
          noun={products.length && products.every(isAccessory) ? ['accessory', 'accessories'] : undefined}
          isPending={results.isPending}
          isError={results.isError}
          onRetry={() => results.refetch()}
          keepParams={['q', 'mode', 'view', 'xray', 'compare']}
          defaultSortLabel={sortLabel}
          quickView
          facets={data?.facets}
          hiddenSlugs={hidden}
          toolbar={<PriceViewChips view={priceView} onChange={(view) => setParam('view', view === 'price' ? null : view)} />}
          emptyFiltersHelp={
            <BreakerChips relaxations={relaxations} hrefFor={(relaxation) => relaxationHref(searchParams, relaxation)} />
          }
          renderCard={({ product, matchingVariants }, index, openQuickView) =>
            cardFor(product, matchingVariants, index + 1, data?.matchInfo?.[product.slug], openQuickView)
          }
        />
      )}

      {query && hiddenHere > 0 && (
        <p className="mt-6 flex items-center gap-2 text-sm text-ink-muted">
          <Eye aria-hidden="true" className="size-4" strokeWidth={1.75} />
          {hiddenHere} hidden for this visit.
          <button type="button" onClick={showAll} className="font-medium text-ink underline underline-offset-4">
            Show again
          </button>
        </p>
      )}

      {query && relaxedMatches.length > 0 && (
        <section aria-labelledby="near-heading" className="mt-16">
          <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Nearly matches</p>
          <h2 id="near-heading" className="mt-3 text-2xl font-semibold tracking-tight">
            Miss one part of your search
          </h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {relaxedMatches
              .filter((match) => !hidden.has(match.product.slug))
              .map((match, index) => (
                <li key={match.product.id}>
                  {cardFor(
                    match.product,
                    match.product.variants,
                    products.length + index + 1,
                    { tags: match.tags, relaxed: true },
                    (slug, colour) => setNearQuickView({ slug, colour }),
                  )}
                </li>
              ))}
          </ul>
        </section>
      )}
      <AnimatePresence>
        {nearQuickView && (
          <QuickView
            key={nearQuickView.slug}
            slug={nearQuickView.slug}
            colour={nearQuickView.colour}
            onClose={() => setNearQuickView(null)}
          />
        )}
      </AnimatePresence>
    </Container>
  )
}
