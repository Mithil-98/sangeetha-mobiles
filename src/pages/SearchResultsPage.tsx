import { Search, Sparkles } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { ProductListing } from '../components/catalogue/ProductListing'
import { Container } from '../components/layout/Container'
import { ButtonLink } from '../components/ui/ButtonLink'
import { useSearch } from '../context/searchContext'
import { useSearchResults } from '../hooks/useSearch'

export function SearchResultsPage() {
  const [searchParams] = useSearchParams()
  const query = (searchParams.get('q') ?? '').trim().slice(0, 100)
  const { openSearch } = useSearch()
  const results = useSearchResults(query)

  const corrected = results.data?.correctedQuery ?? null
  const products = results.data?.products ?? []
  const nothingFound = !results.isPending && !results.isError && products.length === 0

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
          <h2 className="text-xl font-semibold tracking-tight break-words">No phones match “{query}”</h2>
          <p className="mt-2 text-ink-muted">Try a brand or model name, like Galaxy or iPhone.</p>
          <ButtonLink to="/smartphones" className="mt-6">
            Browse all smartphones
          </ButtonLink>
        </div>
      ) : (
        <ProductListing
          products={products}
          isPending={results.isPending}
          isError={results.isError}
          onRetry={() => results.refetch()}
          keepParams={['q']}
          defaultSortLabel="Best match"
        />
      )}
    </Container>
  )
}
