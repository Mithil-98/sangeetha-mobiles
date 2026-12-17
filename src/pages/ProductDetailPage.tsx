import { ShoppingBag } from 'lucide-react'
import { useParams, useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { ProductGallery } from '../components/product/ProductGallery'
import { CompareToggle } from '../components/compare/CompareToggle'
import { StoreAvailability } from '../components/product/StoreAvailability'
import { StoreStockLink } from '../components/stores/StoreStockLink'
import { ColourSelector, StorageSelector } from '../components/product/VariantSelector'
import { Breadcrumbs } from '../components/ui/Breadcrumbs'
import { ErrorState } from '../components/ui/ErrorState'
import { getPlaceholderArt } from '../config/placeholderArt'
import { useCartDrawer } from '../context/cartDrawerContext'
import { useCart } from '../hooks/useCart'
import { useRememberViewed } from '../hooks/useRecentlyViewed'
import { RecentlyViewed } from '../components/product/RecentlyViewed'
import { useProduct, useVariantStock } from '../hooks/useCatalogue'
import { MAX_QUANTITY_PER_ITEM } from '../store/cartStore'
import { ApiError } from '../services/apiClient'
import { formatStorage } from '../utils/catalogueFilters'
import { formatPrice } from '../utils/formatPrice'
import { getColours, getStorageOptionsGb } from '../utils/product'
import { soldOutColours } from '../utils/stock'
import { discountPercent, resolveSelection } from '../utils/variants'
import { NotFoundPage } from './NotFoundPage'
import { WishlistButton } from '../components/wishlist/WishlistButton'

export function ProductDetailPage() {
  const { slug } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()

  const { data: product, isPending, isError, error, refetch } = useProduct(slug ?? '')
  const art = getPlaceholderArt(slug ?? '')
  const selection = product
    ? resolveSelection(
        { ...product, featuredColour: art.featuredColour },
        searchParams.get('colour'),
        searchParams.get('storage'),
      )
    : null

  // Hooks must run on every render, so stock is requested before any early
  // return below. It waits until a variant is known (enabled: false until then).
  const stock = useVariantStock(selection?.variant.id)
  const { items: cartItems, addToCart } = useCart()
  const { openCart } = useCartDrawer()
  useRememberViewed(
    product && selection
      ? { slug: product.slug, brand: product.brand, name: product.name, colorHex: selection.colour.hex }
      : null,
  )

  if (isPending) return <ProductDetailSkeleton />

  if (isError) {
    if (error instanceof ApiError && error.status === 404) return <NotFoundPage />
    return (
      <Container className="py-16">
        <ErrorState message="We couldn't load this product." onRetry={() => refetch()} />
      </Container>
    )
  }

  if (!selection) return <NotFoundPage />

  const { colour, storageGb, variant, storageForColour } = selection
  const discount = discountPercent(variant)

  // Sold out only once stock has loaded and every store has none.
  const soldOut = stock.data?.every((row) => row.quantityAvailable <= 0) ?? false
  const quantityInCart = cartItems.find((item) => item.variantId === variant.id)?.quantity ?? 0
  const atLimit = quantityInCart >= MAX_QUANTITY_PER_ITEM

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
    <Container className="fade-in py-8 sm:py-12">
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
            lensCount={art.lensCount}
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
            soldOut={soldOutColours(product.variants)}
          />

          <StorageSelector
            options={getStorageOptionsGb(product)}
            available={storageForColour}
            selected={storageGb}
            onSelect={(size) => select({ storage: size })}
            soldOut={product.variants
              .filter((v) => v.colorName === colour.name && v.available <= 0 && v.storageGb !== null)
              .map((v) => v.storageGb as number)}
          />

          <div>
            <button
              type="button"
              disabled={soldOut || atLimit}
              aria-describedby="cart-note"
              onClick={() => {
                addToCart({
                  variantId: variant.id,
                  sku: variant.sku,
                  productSlug: product.slug,
                  brand: product.brand,
                  name: product.name,
                  colorName: variant.colorName,
                  colorHex: variant.colorHex,
                  storageGb: variant.storageGb,
                  mrp: variant.mrp,
                  price: variant.price,
                })
                openCart()
              }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
            >
              <ShoppingBag className="size-4" />
              {soldOut ? 'Out of stock' : 'Add to cart'}
            </button>
            <p id="cart-note" className="mt-2 text-center text-xs text-ink-subtle">
              {soldOut
                ? 'This option is not available at any store right now.'
                : atLimit
                  ? `You can buy up to ${MAX_QUANTITY_PER_ITEM} of each phone. All ${MAX_QUANTITY_PER_ITEM} are in your cart.`
                  : quantityInCart > 0
                    ? `${quantityInCart} already in your cart.`
                    : 'Sample store: nothing is charged.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <WishlistButton
              look="page"
              phone={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: variant.colorHex }}
            />
            <CompareToggle
              look="page"
              item={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: variant.colorHex }}
            />
          </div>

          <StoreAvailability
            stores={stock.data}
            isPending={stock.isPending}
            isError={stock.isError}
          />
          <StoreStockLink sku={variant.sku} />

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

      <RecentlyViewed exclude={product.slug} className="mt-20 border-t border-line pt-14 sm:mt-24" />
    </Container>
  )
}

/** Loading placeholder shaped like the product page. */
function ProductDetailSkeleton() {
  return (
    <Container className="py-8 sm:py-12">
      <div aria-busy="true" aria-label="Loading product" className="skeleton">
        <div className="h-4 w-56 max-w-full rounded-full bg-line" />
        <div className="mt-8 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16 [&>*]:min-w-0">
          <div className="aspect-[4/3] rounded-[2rem] bg-surface lg:aspect-square" />
          <div className="flex flex-col gap-5">
            <div className="h-4 w-16 rounded-full bg-line" />
            <div className="h-10 w-64 max-w-full rounded-full bg-line" />
            <div className="h-8 w-40 max-w-full rounded-full bg-line" />
            <div className="mt-6 h-10 w-48 max-w-full rounded-full bg-line" />
            <div className="h-14 rounded-2xl bg-line" />
            <div className="h-14 rounded-full bg-line" />
          </div>
        </div>
      </div>
    </Container>
  )
}
