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
}

/** Summary card linking to a product's detail page. */
export function ProductCard({ product, startingPrice, displayColour }: ProductCardProps) {
  const colours = getColours(product)
  const art = getPlaceholderArt(product.slug)
  const storage = getStorageOptions(product)
  const heroColour =
    colours.find((colour) => colour.name === (displayColour ?? art.featuredColour))?.hex ??
    colours[0]?.hex ??
    '#8E8E95'

  return (
    <Link
      to={
        displayColour
          ? `/smartphones/${product.slug}?colour=${encodeURIComponent(displayColour)}`
          : `/smartphones/${product.slug}`
      }
      className="group block rounded-3xl border border-line bg-surface p-5 transition duration-500 ease-premium hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] sm:p-6"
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
      <p className="mt-4 text-sm">
        From <span className="text-base font-semibold">{formatPrice(startingPrice ?? getStartingPrice(product))}</span>
      </p>
    </Link>
  )
}
