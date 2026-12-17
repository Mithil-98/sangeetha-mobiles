import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import { Link } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import type { Product } from '../../types/catalogue'
import { formatPrice } from '../../utils/formatPrice'
import { getColours, getStartingPrice, getStorageOptions } from '../../utils/product'
import { PhoneVisual } from './PhoneVisual'

interface ProductCardProps {
  product: Product
  /** Override the "From" price, e.g. the cheapest variant matching filters. */
  startingPrice?: number
  /** Colour to show in the illustration, e.g. the colour being filtered by. */
  displayColour?: string
  /** Stores with stock (of the variants shown), out of how many stores in all. */
  storeStock?: { stores: string[]; total: number }
  /** A control shown over the picture, e.g. the Compare button. It sits
   *  beside the card's link, not inside it (a button can't be in a link). */
  action?: ReactNode
}

function describeStoreStock({ stores, total }: { stores: string[]; total: number }): string {
  if (stores.length === 0) return 'Not in stock at any store'
  if (stores.length === total && total > 1) return `In stock at all ${total} stores`
  return `In stock in ${stores.join(', ')}`
}

/** Summary card linking to a product's detail page. */
export function ProductCard({ product, startingPrice, displayColour, storeStock, action }: ProductCardProps) {
  const colours = getColours(product)
  const art = getPlaceholderArt(product.slug)
  const storage = getStorageOptions(product)
  const heroColour =
    colours.find((colour) => colour.name === (displayColour ?? art.featuredColour))?.hex ??
    colours[0]?.hex ??
    '#8E8E95'

  return (
    <div className="group relative rounded-3xl transition duration-500 ease-premium hover:-translate-y-1">
      <Link
        to={
          displayColour
            ? `/smartphones/${product.slug}?colour=${encodeURIComponent(displayColour)}`
            : `/smartphones/${product.slug}`
        }
        className="block rounded-3xl border border-line bg-surface p-5 transition duration-500 ease-premium group-hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] sm:p-6"
      >
        <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl bg-canvas">
          <PhoneVisual
            colorHex={heroColour}
            lensCount={art.lensCount}
            className="w-[38%] transition duration-700 ease-premium group-hover:scale-105"
          />
        </div>

        <div className="mt-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-subtle">{product.brand}</p>
            <h3 className="mt-1 text-xl font-semibold tracking-tight">{product.name}</h3>
          </div>
          <ul className="flex gap-1.5 pt-1" aria-label={`${colours.length} colours`}>
            {colours.map((colour) => (
              <li
                key={colour.name}
                title={colour.name}
                className="size-3.5 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: colour.hex }}
              />
            ))}
          </ul>
        </div>

        <p className="mt-2 text-sm text-ink-muted">{storage.join(' · ')}</p>
        {storeStock && (
          <p
            className={`mt-3 flex items-start gap-1.5 text-sm ${
              storeStock.stores.length ? 'text-ink-muted' : 'text-ink-subtle'
            }`}
          >
            <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0">{describeStoreStock(storeStock)}</span>
          </p>
        )}
        <p className="mt-4 text-sm">
          From <span className="text-base font-semibold">{formatPrice(startingPrice ?? getStartingPrice(product))}</span>
        </p>
      </Link>
      {action && <div className="absolute top-8 right-8 sm:top-9 sm:right-9">{action}</div>}
    </div>
  )
}
