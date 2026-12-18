import { Link, useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { ProductListing } from '../components/catalogue/ProductListing'
import { Container } from '../components/layout/Container'
import { useProducts } from '../hooks/useCatalogue'
import { ACCESSORY_TYPES } from '../utils/specs'

/**
 * Accessories: chargers, audio, cases, screen protectors, power banks and
 * cables, with a type filter on top of the usual brand, price and colour
 * filters. The type lives in the address (?type=cases) like other filters.
 */
export function AccessoriesPage() {
  const { data: accessories = [], isPending, isError, refetch } = useProducts('accessories')
  const [searchParams] = useSearchParams()
  const type = searchParams.get('type')
  const active = ACCESSORY_TYPES.find((option) => option.slug === type)?.slug ?? null
  const shown = active ? accessories.filter((product) => product.categorySlug === active) : accessories

  const chip = (slug: string | null, label: string) => {
    const params = new URLSearchParams(searchParams)
    if (slug) params.set('type', slug)
    else params.delete('type')
    const selected = active === slug
    const count = slug ? accessories.filter((product) => product.categorySlug === slug).length : accessories.length
    return (
      <li key={slug ?? 'all'}>
        <Link
          to={{ search: params.toString() }}
          replace
          preventScrollReset
          aria-current={selected ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition duration-300 ease-premium ${
            selected ? 'border-ink bg-ink text-canvas' : 'border-line hover:border-ink'
          }`}
        >
          {label}
          {!isPending && <span className={selected ? 'text-canvas/70' : 'text-ink-subtle'}>{count}</span>}
        </Link>
      </li>
    )
  }

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title={active ? `${ACCESSORY_TYPES.find((o) => o.slug === active)?.label} · Accessories` : 'Accessories'} />

      <header className="max-w-2xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Shop</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight hyphens-auto max-[22rem]:text-3xl sm:text-6xl">
          Accessories
        </h1>
        <p className="mt-4 text-lg text-ink-muted">
          Chargers, earbuds, cases, screen protection, power banks and cables, with the phones each one is made for.
        </p>
      </header>

      <nav aria-label="Accessory type" className="mt-8">
        <ul className="flex flex-wrap gap-2">
          {chip(null, 'All')}
          {ACCESSORY_TYPES.map((option) => chip(option.slug, option.label))}
        </ul>
      </nav>

      <ProductListing
        products={shown}
        isPending={isPending}
        isError={isError}
        onRetry={() => refetch()}
        keepParams={['type']}
        noun={['accessory', 'accessories']}
      />
    </Container>
  )
}
