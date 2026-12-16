import { ShoppingBag } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { ProductGallery } from '../components/product/ProductGallery'
import { StoreAvailability } from '../components/product/StoreAvailability'
import { ColourSelector, StorageSelector } from '../components/product/VariantSelector'
import { Breadcrumbs } from '../components/ui/Breadcrumbs'
import { getProductBySlug, getStockForVariant } from '../services/catalogueService'
import { formatStorage } from '../utils/catalogueFilters'
import { formatPrice } from '../utils/formatPrice'
import { getColours, getStorageOptionsGb } from '../utils/product'
import { discountPercent, resolveSelection } from '../utils/variants'
import { NotFoundPage } from './NotFoundPage'

export function ProductDetailPage() {
  const { slug } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()

  const product = slug ? getProductBySlug(slug) : undefined
  const selection = product
    ? resolveSelection(product, searchParams.get('colour'), searchParams.get('storage'))
    : null

  if (!product || !selection) return <NotFoundPage />

  const { colour, storageGb, variant, storageForColour } = selection
  const stores = getStockForVariant(variant.id)
  const discount = discountPercent(variant)

  // Keep the chosen colour and storage in the URL, so the exact variant can be
  // shared or bookmarked. If a colour lacks the current storage, the
  // selection logic falls back to the nearest available size.
  const select = (next: { colour?: string; storage?: number }) => {
    setSearchParams(
      {
        colour: next.colour ?? colour.name,
        storage: String(next.storage ?? storageGb),
      },
      { replace: true, preventScrollReset: true },
    )
  }

  return (
    <Container className="py-8 sm:py-12">
      <PageTitle title={`${product.name} ${formatStorage(storageGb)} ${colour.name}`} />

      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Smartphones', to: '/smartphones' },
          { label: product.name },
        ]}
      />

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ProductGallery
            productName={product.name}
            colorName={colour.name}
            colorHex={colour.hex}
            lensCount={product.lensCount}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <div>
            <p className="text-sm font-medium text-ink-subtle">{product.brand}</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
              {product.name}
            </h1>

            <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1" aria-live="polite">
              <span className="text-3xl font-semibold tracking-tight">
                {formatPrice(variant.price)}
              </span>
              {discount > 0 && (
                <>
                  <span className="text-ink-subtle line-through">
                    <span className="sr-only">Maximum retail price </span>
                    {formatPrice(variant.mrp)}
                  </span>
                  <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-sm font-medium text-accent">
                    {discount}% off
                  </span>
                </>
              )}
            </div>
            <p className="mt-2 text-xs text-ink-subtle">
              Sample development price, not a real offer.
            </p>
          </div>

          <ColourSelector
            colours={getColours(product)}
            selected={colour.name}
            onSelect={(name) => select({ colour: name })}
          />

          <StorageSelector
            options={getStorageOptionsGb(product)}
            available={storageForColour}
            selected={storageGb}
            onSelect={(size) => select({ storage: size })}
          />

          <div>
            <button
              type="button"
              disabled
              aria-describedby="cart-note"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas opacity-40"
            >
              <ShoppingBag className="size-4" />
              Add to cart
            </button>
            <p id="cart-note" className="mt-2 text-center text-xs text-ink-subtle">
              The cart is coming soon.
            </p>
          </div>

          <StoreAvailability stores={stores} />

          <section aria-labelledby="details-heading">
            <h2 id="details-heading" className="font-semibold">
              Details
            </h2>
            <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
              {[
                ['Brand', product.brand],
                ['Model', product.name],
                ['Colour', colour.name],
                ['Storage', formatStorage(storageGb)],
                ['SKU', variant.sku],
              ].map(([term, value]) => (
                <div key={term} className="flex justify-between gap-4 py-3">
                  <dt className="text-ink-muted">{term}</dt>
                  <dd className="text-right font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </Container>
  )
}
