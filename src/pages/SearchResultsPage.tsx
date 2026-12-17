import { Search, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router'
import { useSearchParams } from 'react-router'
import { ProductCard } from '../components/product/ProductCard'
import { Reveal } from '../components/ui/Reveal'
import { PageTitle } from '../components/PageTitle'
import { SmartNote, UnderstoodChips } from '../components/search/UnderstoodChips'
import { ProductListing } from '../components/catalogue/ProductListing'
import { Container } from '../components/layout/Container'
import { ButtonLink } from '../components/ui/ButtonLink'
import { useSearch } from '../context/searchContext'
import { useSearchResults } from '../hooks/useSearch'
import { formatPrice } from '../utils/formatPrice'

export function SearchResultsPage() {
  const [searchParams] = useSearchParams()
  const query = (searchParams.get('q') ?? '').trim().slice(0, 100)
  const { openSearch } = useSearch()
  const results = useSearchResults(query)

  const corrected = results.data?.correctedQuery ?? null
  const products = results.data?.products ?? []
  const understood = results.data?.understood ?? []
  const priceHint = results.data?.priceHint ?? null
  const relaxations = results.data?.relaxations ?? []
  const recommended = results.data?.recommended ?? []
  const nothingFound = !results.isPending && !results.isError && products.length === 0
  // "Cheapest black phone" comes back cheapest first: name the order that way.
  const sortLabel = understood.find((part) => part.kind === 'sort')?.label ?? 'Best match'

  // Taking a chip out keeps any filters chosen on this page.
  const searchWithout = (text: string) => {
    const params = new URLSearchParams(searchParams)
    if (text) params.set('q', text)
    else params.delete('q')
    const rest = params.toString()
    return rest ? `/search?${rest}` : '/search'
  }

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title={query ? `Search: ${query}` : 'Search'} />

      <header className="max-w-3xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Search</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight break-words max-[22rem]:text-3xl sm:text-6xl">
          {query ? <>Results for “{query}”</> : 'Search the store'}
        </h1>
        {corrected && (
          <p className="mt-4 flex items-start gap-2 text-lg text-ink-muted">
            <Sparkles aria-hidden="true" className="mt-1.5 size-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0 break-words">
              Showing results for <strong className="font-semibold text-ink">{corrected}</strong>
            </span>
          </p>
        )}
        {understood.length > 0 && (
          <div className="mt-5">
            <p className="sr-only">Understood from your search:</p>
            <UnderstoodChips parts={understood} linkTo={searchWithout} />
          </div>
        )}
        <SmartNote note={results.data?.note} className="mt-4 max-w-xl text-base" />
        <button
          type="button"
          onClick={openSearch}
          className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium transition duration-300 ease-premium hover:border-ink"
        >
          <Search className="size-4" strokeWidth={1.75} />
          {query ? 'Search again' : 'Open search'}
        </button>
      </header>

      {!query ? null : nothingFound ? (
        <div className="mt-12 rounded-3xl border border-line bg-surface px-6 py-16 text-center">
          <h2 className="text-xl font-semibold tracking-tight break-words">
            {understood.length ? 'No phones match all of that' : <>No phones match “{query}”</>}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-ink-muted">
            {priceHint !== null
              ? `Nothing is that low right now. The lowest price for the rest of your search is ${formatPrice(priceHint)}.`
              : relaxations.length
                ? 'These would find phones:'
                : understood.length
                  ? 'Try removing one of the parts above.'
                  : 'Try a brand or model name, like Galaxy or iPhone.'}
          </p>
          {relaxations.length > 0 && (
            <ul className="mt-5 flex flex-wrap justify-center gap-2">
              {relaxations.map((relaxation) => (
                <li key={relaxation.query}>
                  <Link
                    to={searchWithout(relaxation.query)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2 text-sm transition duration-300 ease-premium hover:border-ink"
                  >
                    <X aria-hidden="true" className="size-3.5 text-ink-muted" strokeWidth={2} />
                    Without <span className="font-medium">{relaxation.label}</span>{' '}
                    <span className="text-ink-muted">
                      · {relaxation.count} {relaxation.count === 1 ? 'phone' : 'phones'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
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
            {results.data?.recommendedReason}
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
      {!query || nothingFound ? null : (
        <ProductListing
          products={products}
          isPending={results.isPending}
          isError={results.isError}
          onRetry={() => results.refetch()}
          keepParams={['q']}
          defaultSortLabel={sortLabel}
          quickView
        />
      )}
    </Container>
  )
}
