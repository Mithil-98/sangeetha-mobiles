import { PackageSearch, X } from 'lucide-react'
import type { Product, ProductVariant } from '../../types/catalogue'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import { fullProductName } from '../../utils/productName'
import { closestAvailable } from '../../utils/searchCard'

interface StockCheckerProps {
  products: Product[]
  /** The chosen option's SKU, from the page address */
  sku: string | null
  onChange: (sku: string | null) => void
  /** Stores holding the chosen option, out of how many listed */
  summary: { inStock: number; total: number } | null
}

const variantLabel = (variant: ProductVariant) =>
  [variant.colorName, variant.storageGb ? formatStorage(variant.storageGb) : null].filter(Boolean).join(' · ')

const SELECT =
  'h-11 w-full min-w-0 rounded-2xl border border-line bg-surface px-3 text-sm transition focus-visible:border-ink focus-visible:outline-none'

/** Choose a phone and option to see its live stock at every store. */
export function StockChecker({ products, sku, onChange, summary }: StockCheckerProps) {
  const product = sku
    ? products.find((item) => item.variants.some((variant) => variant.sku.toLowerCase() === sku.toLowerCase()))
    : undefined
  const variant = product?.variants.find((item) => item.sku.toLowerCase() === sku?.toLowerCase())
  const alternative = variant ? closestAvailable(product!.variants, variant) : undefined
  const unknownSku = Boolean(sku) && products.length > 0 && !variant

  return (
    <section aria-labelledby="stock-checker-heading" className="rounded-3xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="stock-checker-heading" className="flex items-center gap-2 text-sm font-semibold">
          <PackageSearch aria-hidden="true" className="size-4" strokeWidth={1.75} />
          Check stock of a phone
        </h2>
        {sku && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1 text-xs text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          >
            <X aria-hidden="true" className="size-3.5" /> Clear
          </button>
        )}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="min-w-0">
          <span className="sr-only">Phone</span>
          <select
            className={SELECT}
            value={product?.slug ?? ''}
            onChange={(event) => {
              const next = products.find((item) => item.slug === event.target.value)
              const first = next ? (next.variants.find((v) => v.available > 0) ?? next.variants[0]) : undefined
              onChange(first?.sku ?? null)
            }}
          >
            <option value="">Choose a phone…</option>
            {products.map((item) => (
              <option key={item.slug} value={item.slug}>
                {fullProductName(item.brand, item.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0">
          <span className="sr-only">Colour and storage</span>
          <select
            className={SELECT}
            value={variant?.sku ?? ''}
            disabled={!product}
            onChange={(event) => onChange(event.target.value || null)}
          >
            {!product && <option value="">Colour and storage</option>}
            {product?.variants.map((item) => (
              <option key={item.sku} value={item.sku}>
                {variantLabel(item)} · {formatPrice(item.price)}
                {item.available > 0 ? '' : ' · sold out'}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div aria-live="polite" className="mt-3 text-sm">
        {unknownSku && <p className="text-ink-muted">That product code isn't in the catalogue.</p>}
        {variant && summary && summary.inStock > 0 && (
          <p className="text-ink-muted">
            <span className="font-medium text-[#208356]">In stock at {summary.inStock}</span> of {summary.total}{' '}
            {summary.total === 1 ? 'store' : 'stores'} · {variant.sku}
          </p>
        )}
        {variant && summary && summary.inStock === 0 && (
          <div className="rounded-2xl bg-canvas p-3">
            <p className="font-medium">
              {fullProductName(product!.brand, product!.name)} in {variantLabel(variant)} is out of stock at every store
              right now.
            </p>
            {alternative ? (
              <button
                type="button"
                onClick={() => onChange(alternative.sku)}
                className="mt-2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
              >
                Show {variantLabel(alternative)} instead (in stock)
              </button>
            ) : (
              <p className="mt-1 text-ink-muted">No other option of this phone is in stock either.</p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
