import type { ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Info, Plus, X } from 'lucide-react'
import { Link } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { PhoneVisual } from '../components/product/PhoneVisual'
import { ButtonLink } from '../components/ui/ButtonLink'
import { getPlaceholderArt } from '../config/placeholderArt'
import { useSearch } from '../context/searchContext'
import { useStores } from '../hooks/useCatalogue'
import { useCompare } from '../hooks/useCompare'
import { ApiError } from '../services/apiClient'
import { fetchProduct } from '../services/catalogueService'
import { MAX_COMPARE, type CompareItem } from '../store/compareStore'
import type { Product } from '../types/catalogue'
import { formatStorage, storeLabels, storesWithStock } from '../utils/catalogueFilters'
import { formatPrice } from '../utils/formatPrice'
import { tintedCanvas } from '../utils/pageTint'
import { getColours, getStorageOptionsGb } from '../utils/product'
import { fullProductName } from '../utils/productName'
import { productPath } from '../utils/productPath'

/** Everything compared, worked out from one product's variants on sale. */
function summarise(product: Product, labels: Map<number, string>) {
  const prices = product.variants.map((variant) => variant.price)
  const saving = Math.max(0, ...product.variants.map((variant) => variant.mrp - variant.price))
  const savingVariant = product.variants.find((variant) => variant.mrp - variant.price === saving)
  return {
    lowest: Math.min(...prices),
    highest: Math.max(...prices),
    saving,
    savingPercent: savingVariant && saving > 0 ? Math.round((saving / savingVariant.mrp) * 100) : 0,
    storage: getStorageOptionsGb(product),
    colours: getColours(product),
    optionsInStock: product.variants.filter((variant) => variant.available > 0).length,
    options: product.variants.length,
    stores: storesWithStock(product.variants, labels),
  }
}

type Summary = ReturnType<typeof summarise>

const ROWS: { key: string; label: string; render: (s: Summary, lowestOverall: number | null) => ReactNode }[] = [
  {
    key: 'price',
    label: 'Price',
    render: (s, lowestOverall) => (
      <>
        <span className="font-semibold tabular-nums">
          {s.lowest === s.highest ? formatPrice(s.lowest) : `${formatPrice(s.lowest)} – ${formatPrice(s.highest)}`}
        </span>
        {lowestOverall !== null && s.lowest === lowestOverall && (
          <span className="mt-1.5 block w-fit rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
            Lowest price
          </span>
        )}
      </>
    ),
  },
  {
    key: 'saving',
    label: 'Saving on MRP',
    render: (s) =>
      s.saving > 0 ? (
        <>
          Up to <span className="font-medium tabular-nums">{formatPrice(s.saving)}</span>
          <span className="text-ink-muted"> ({s.savingPercent}%)</span>
        </>
      ) : (
        <span className="text-ink-muted">No discount</span>
      ),
  },
  {
    key: 'storage',
    label: 'Storage',
    render: (s) => (
      <ul className="flex flex-wrap gap-1.5">
        {s.storage.map((size) => (
          <li key={size} className="rounded-full border border-line px-2.5 py-0.5 text-sm whitespace-nowrap">
            {formatStorage(size)}
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: 'colours',
    label: 'Colours',
    render: (s) => (
      <ul className="space-y-2.5 sm:space-y-1.5">
        {s.colours.map((colour) => (
          // Phones: dot above the name, so long names get the full column width
          <li key={colour.name} className="flex flex-col items-start gap-1 text-xs sm:flex-row sm:items-center sm:gap-2 sm:text-sm">
            <span
              aria-hidden="true"
              className="size-3.5 shrink-0 rounded-full ring-1 ring-black/15"
              style={{ backgroundColor: colour.hex }}
            />
            <span className="min-w-0 hyphens-auto">{colour.name}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: 'stock',
    label: 'In stock',
    render: (s) =>
      s.optionsInStock === 0 ? (
        <span className="text-ink-muted">Out of stock</span>
      ) : (
        <>
          {s.optionsInStock} of {s.options} {s.options === 1 ? 'option' : 'options'}
          <span className="block text-xs text-ink-muted">colour and storage</span>
        </>
      ),
  },
  {
    key: 'stores',
    label: 'Stores with stock',
    render: (s) =>
      s.stores.length === 0 ? (
        <span className="text-ink-muted">None right now</span>
      ) : (
        <ul className="space-y-1 text-sm">
          {s.stores.map((store) => (
            <li key={store}>{store}</li>
          ))}
        </ul>
      ),
  },
]

export function ComparePage() {
  const compare = useCompare()
  const { openSearch } = useSearch()
  const stores = useStores()
  const labels = storeLabels(stores.data ?? [])

  // Fresh prices and stock for each chosen phone (shared cache with product pages).
  const results = useQueries({
    queries: compare.items.map((item) => ({
      queryKey: ['product', item.slug],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchProduct(item.slug, signal),
      retry: (count: number, error: Error) => !(error instanceof ApiError && error.status === 404) && count < 2,
    })),
  })

  const columns = compare.items.map((item, index) => {
    const result = results[index]
    const product = result?.data
    return {
      item,
      result,
      summary: product && product.variants.length > 0 ? summarise(product, labels) : null,
    }
  })
  const loaded = columns.filter((column) => column.summary)
  const lowestOverall =
    loaded.length >= 2 ? Math.min(...loaded.map((column) => column.summary!.lowest)) : null
  const emptySlots = compare.items.length > 0 ? MAX_COMPARE - compare.items.length : 0
  const columnCount = compare.items.length + emptySlots

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Compare phones" />
      <header className="max-w-3xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Compare</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-6xl">Side by side</h1>
        <p className="mt-4 text-lg text-ink-muted">
          Up to {MAX_COMPARE} phones, with live prices and stock from the catalogue.
        </p>
      </header>

      {compare.items.length === 0 ? (
        <div className="mt-12 rounded-3xl border border-line bg-surface px-6 py-16 text-center">
          <h2 className="text-xl font-semibold tracking-tight">Nothing to compare yet</h2>
          <p className="mx-auto mt-2 max-w-md text-ink-muted">
            Press <span className="font-medium text-ink">Compare</span> on any phone to add it here.
          </p>
          <ButtonLink to="/smartphones" className="mt-6">
            Browse smartphones
          </ButtonLink>
        </div>
      ) : (
        <>
          <div className="mt-12 flex items-center justify-between gap-4">
            <p className="text-sm text-ink-muted">
              {compare.items.length} of {MAX_COMPARE} chosen
            </p>
            <button
              type="button"
              onClick={compare.clear}
              className="text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
            >
              Clear all
            </button>
          </div>

          <table className="mt-4 w-full table-fixed border-separate border-spacing-x-2 sm:border-spacing-x-4">
            <caption className="sr-only">Phones compared side by side</caption>
            <thead>
              <tr>
                {columns.map(({ item }) => (
                  <th key={item.slug} id={`compare-${item.slug}`} scope="col" className="align-top font-normal">
                    <PhoneHeading item={item} onRemove={() => compare.remove(item.slug)} />
                  </th>
                ))}
                {Array.from({ length: emptySlots }, (_, index) => (
                  <td key={`empty-${index}`} className="align-top">
                    <button
                      type="button"
                      onClick={openSearch}
                      className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line px-2 text-center text-sm text-ink-muted transition hover:border-ink hover:text-ink"
                    >
                      <Plus aria-hidden="true" className="size-5" strokeWidth={1.75} />
                      Add a phone
                    </button>
                  </td>
                ))}
              </tr>
            </thead>
            {ROWS.map((row) => (
              <tbody key={row.key}>
                <tr>
                  <th
                    id={`row-${row.key}`}
                    colSpan={columnCount}
                    scope="colgroup"
                    className="border-b border-line pt-8 pb-2 text-left text-xs font-medium tracking-wide text-ink-subtle uppercase"
                  >
                    {row.label}
                  </th>
                </tr>
                <tr>
                  {columns.map(({ item, result, summary }) => (
                    <td
                      key={item.slug}
                      headers={`row-${row.key} compare-${item.slug}`}
                      className="pt-3 align-top text-[15px] break-words"
                    >
                      {summary ? (
                        row.render(summary, lowestOverall)
                      ) : result?.isPending ? (
                        <span aria-hidden="true" className="block h-5 w-3/4 skeleton rounded-full bg-line" />
                      ) : (
                        <span className="text-ink-subtle">—</span>
                      )}
                    </td>
                  ))}
                  {Array.from({ length: emptySlots }, (_, index) => (
                    <td key={`empty-${index}`} />
                  ))}
                </tr>
              </tbody>
            ))}
          </table>

          {/* Problems loading one phone are shown once, below the table */}
          {columns.map(({ item, result }) =>
            result?.isError ? (
              <p key={item.slug} className="mt-6 text-sm text-ink-muted">
                {result.error instanceof ApiError && result.error.status === 404
                  ? `${fullProductName(item.brand, item.name)} is no longer sold. `
                  : `We couldn't load ${fullProductName(item.brand, item.name)}. `}
                {result.error instanceof ApiError && result.error.status === 404 ? (
                  <button type="button" onClick={() => compare.remove(item.slug)} className="underline underline-offset-4">
                    Remove it
                  </button>
                ) : (
                  <button type="button" onClick={() => result.refetch()} className="underline underline-offset-4">
                    Try again
                  </button>
                )}
              </p>
            ) : null,
          )}

          <p className="mt-10 flex max-w-2xl items-start gap-2 text-sm text-ink-muted">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
            <span>
              Camera, battery, display and performance details aren't in the catalogue yet, so they can't be
              compared. Sample development data: prices and stock are fictional.
            </span>
          </p>
        </>
      )}
    </Container>
  )
}

function PhoneHeading({ item, onRemove }: { item: CompareItem; onRemove: () => void }) {
  const name = fullProductName(item.brand, item.name)
  const colour = item.colorHex ?? '#8e8e95'
  return (
    <div className="relative text-left">
      <Link
        to={`${productPath(item.slug)}`}
        className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <span
          className="flex aspect-[4/5] items-center justify-center rounded-2xl"
          style={{ backgroundColor: tintedCanvas(colour) }}
        >
          <PhoneVisual
            colorHex={colour}
            lensCount={getPlaceholderArt(item.slug).lensCount}
            kind={getPlaceholderArt(item.slug).kind}
            className="w-[42%] transition duration-700 ease-premium group-hover:scale-105"
          />
        </span>
        <span className="mt-3 block text-xs text-ink-subtle">{item.brand}</span>
        <span className="mt-0.5 block text-base font-semibold tracking-tight break-words sm:text-lg">
          {item.name}
        </span>
      </Link>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${name} from compare`}
        className="absolute top-2 right-2 inline-flex size-8 items-center justify-center rounded-full bg-white/80 text-ink shadow-sm ring-1 ring-black/10 backdrop-blur transition hover:bg-white"
      >
        <X className="size-4" strokeWidth={2} />
      </button>
    </div>
  )
}
