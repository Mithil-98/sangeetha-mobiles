import { useProducts, useStores } from '../../hooks/useCatalogue'
import type { CompareItem } from '../../store/compareStore'
import type { Product } from '../../types/catalogue'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import { fullProductName } from '../../utils/productName'

/**
 * The compare tray's quick look: the chosen phones side by side (price,
 * storage, colours and where one is in stock), without leaving the page.
 * The full comparison is still one tap away on /compare.
 */
export function CompareQuickLook({ items }: { items: CompareItem[] }) {
  const products = useProducts('smartphones')
  const stores = useStores()
  const storeName = (id: number) => {
    const store = stores.data?.find((s) => s.id === id)
    return store ? store.name.replace(/^Dev Test Store - /, '') : null
  }
  const find = (slug: string): Product | undefined => products.data?.find((p) => p.slug === slug)

  return (
    <div
      className="grid gap-3 text-xs"
      style={{ gridTemplateColumns: `repeat(${Math.max(1, items.length)}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const product = find(item.slug)
        const name = fullProductName(item.brand, item.name)
        if (!product) {
          return (
            <div key={item.slug} className="min-w-0">
              <p className="font-semibold leading-snug">{name}</p>
              <p className="mt-1 text-ink-muted">{products.isPending ? 'Loading…' : 'Details unavailable'}</p>
            </div>
          )
        }
        const prices = product.variants.map((v) => v.price)
        const low = Math.min(...prices)
        const high = Math.max(...prices)
        const storage = [...new Set(product.variants.map((v) => v.storageGb).filter((g): g is number => g !== null))].sort((a, b) => a - b)
        const colours = [...new Map(product.variants.map((v) => [v.colorName ?? '', v])).values()].map((v) => ({
          name: v.colorName ?? 'Colour',
          hex: v.colorHex ?? '#8e8e95',
          inStock: product.variants.some((x) => x.colorName === v.colorName && x.available > 0),
        }))
        // The store holding the most in-stock options of this phone.
        const counts = new Map<number, number>()
        for (const variant of product.variants) for (const id of variant.inStockAt) counts.set(id, (counts.get(id) ?? 0) + 1)
        const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
        const best = ranked[0] ? storeName(ranked[0][0]) : null
        return (
          <div key={item.slug} className="min-w-0">
            <p className="font-semibold leading-snug">{name}</p>
            <p className="mt-1.5 tabular-nums">
              {formatPrice(low)}
              {high > low && <span className="text-ink-muted">–{formatPrice(high)}</span>}
            </p>
            <p className="mt-1 text-ink-muted">{storage.map((g) => formatStorage(g)).join(' · ') || '—'}</p>
            <ul className="mt-1.5 flex flex-wrap gap-1" aria-label={`Colours of ${name}`}>
              {colours.map((colour) => (
                <li
                  key={colour.name}
                  title={`${colour.name}${colour.inStock ? '' : ' (sold out)'}`}
                  className={`relative size-3.5 rounded-full ring-1 ring-black/15 ${colour.inStock ? '' : 'opacity-40'}`}
                  style={{ backgroundColor: colour.hex }}
                >
                  <span className="sr-only">
                    {colour.name}
                    {colour.inStock ? '' : ', sold out'}
                  </span>
                </li>
              ))}
            </ul>
            <p className={`mt-1.5 leading-snug ${best ? 'text-[#208356]' : 'text-ink-muted'}`}>
              {best ? `In stock at ${best}${ranked.length > 1 ? ` +${ranked.length - 1}` : ''}` : 'Sold out everywhere'}
            </p>
          </div>
        )
      })}
    </div>
  )
}
