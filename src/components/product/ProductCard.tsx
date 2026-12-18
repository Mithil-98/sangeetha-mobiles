import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import { Link } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import type { Product, ProductVariant } from '../../types/catalogue'
import { useVariantSwatches } from '../../hooks/useVariantSwatches'
import { formatStorage, storesWithStock } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import { tintedCanvas } from '../../utils/pageTint'
import { getColours, getStorageOptionsGb } from '../../utils/product'
import { fullProductName } from '../../utils/productName'
import { allSoldOut, describeStock, fromPrice, isInStock, soldOutColours, soldOutStorage } from '../../utils/stock'
import { WishlistButton } from '../wishlist/WishlistButton'
import { PhoneVisual } from './PhoneVisual'
import { SwatchPicker } from './SwatchPicker'
import { productPath } from '../../utils/productPath'
import { discountPercent } from '../../utils/variants'
import { optionText } from '../../utils/specs'

interface ProductCardProps {
  product: Product
  /** Override the "From" price, e.g. the cheapest variant matching filters. */
  startingPrice?: number
  /** Colour to show in the illustration, e.g. the colour being filtered by. */
  displayColour?: string
  /** Stores with stock (of the variants shown), out of how many stores in all. */
  storeStock?: { stores: string[]; total: number }
  /** The options being shown (e.g. those matching the filters). All by default. */
  variants?: ProductVariant[]
  /** A control shown over the picture, e.g. the Compare button. It sits
   *  beside the card's link, not inside it (a button can't be in a link).
   *  Live cards can pass a function, to act on the option being shown. */
  action?: ReactNode | ((chosen: ProductVariant | undefined) => ReactNode)
  /** Live colour and storage swatches: choosing one swaps the picture,
   *  price and real stock in place (the /smartphones listing). */
  live?: boolean
  /** Store id -> name, for a live card's "in stock at" line */
  storeLabels?: Map<number, string>
}

function describeStoreStock({ stores, total }: { stores: string[]; total: number }): string {
  if (stores.length === 0) return 'Not in stock at any store'
  if (stores.length === total && total > 1) return `In stock at all ${total} stores`
  return `In stock in ${stores.join(', ')}`
}

const hoverLift = 'group relative rounded-3xl transition duration-500 ease-premium hover:-translate-y-1'
const overlayAction =
  'pointer-events-none absolute top-8 right-8 left-[4.75rem] flex justify-end sm:top-9 sm:right-9 sm:left-[5rem] [&>*]:pointer-events-auto'

/** Summary card linking to a product's detail page. */
export function ProductCard(props: ProductCardProps) {
  return props.live ? <LiveProductCard {...props} /> : <StaticProductCard {...props} />
}

/**
 * A card with live swatches. It starts on the cheapest option in stock
 * (matching the filters); picking a colour or storage swaps the picture,
 * price, stock badge and link in place. A sold-out pick is shown honestly,
 * with the closest option in stock one tap away.
 */
function LiveProductCard({ product, variants, displayColour, storeLabels, action }: ProductCardProps) {
  const options = variants?.length ? variants : product.variants
  const art = getPlaceholderArt(product.slug)
  // Filtering by colour: start on that colour (its best option).
  const preferred = displayColour
    ? [...options]
        .filter((v) => v.colorName?.toLowerCase() === displayColour.toLowerCase())
        .sort((a, b) => Number(b.available > 0) - Number(a.available > 0) || a.price - b.price)[0]
    : undefined
  const { swatches, chosen, alternative, storageOptions, chooseColour, chooseStorage, chooseVariant } =
    useVariantSwatches(options, preferred)
  if (!chosen) return null
  const name = fullProductName(product.brand, product.name)
  const heroColour = chosen.colorHex ?? swatches[0]?.hex ?? '#8E8E95'
  const soldOut = chosen.available <= 0
  const href = chosen.colorName
    ? `${productPath(product.slug)}?colour=${encodeURIComponent(chosen.colorName)}${chosen.storageGb ? `&storage=${chosen.storageGb}` : ''}${chosen.ramGb && new Set(options.map((v) => v.ramGb)).size > 1 ? `&ram=${chosen.ramGb}` : ''}${chosen.optionLabel ? `&fit=${encodeURIComponent(chosen.optionLabel)}` : ''}`
    : `${productPath(product.slug)}`
  const stores = storeLabels?.size ? storesWithStock([chosen], storeLabels) : null
  const shownAction = typeof action === 'function' ? action(chosen) : action

  return (
    <div className={hoverLift}>
      <div className="rounded-3xl border border-line bg-surface p-5 transition duration-500 ease-premium group-hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] sm:p-6">
        <Link to={href} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
          {/* The same soft colour tint as Quick View, Cart and Checkout: it
              follows the chosen colour (instantly under reduced motion). */}
          <div
            data-tint={chosen.colorHex ?? undefined}
            className={`relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl bg-canvas transition-colors duration-700 ease-premium motion-reduce:transition-none ${
              soldOut ? 'grayscale-[0.6]' : ''
            }`}
            style={chosen.colorHex ? { backgroundColor: tintedCanvas(chosen.colorHex) } : undefined}
          >
            <PhoneVisual
              colorHex={heroColour}
              lensCount={art.lensCount}
              kind={art.kind}
              className={`w-[38%] transition duration-700 ease-premium group-hover:scale-105 ${soldOut ? 'opacity-50' : ''}`}
            />
            <span
              className={`absolute bottom-3 left-3 rounded-full px-3 py-1 text-xs font-medium ${
                soldOut ? 'bg-ink/85 text-canvas' : chosen.available <= 3 ? 'bg-[#A86400] text-white' : 'bg-[#208356] text-white'
              }`}
            >
              {describeStock(chosen.available)}
            </span>
            {product.isNewArrival && (
              <span className="absolute right-3 bottom-3 rounded-full bg-ink px-2.5 py-1 text-[0.6875rem] font-semibold tracking-wide text-canvas uppercase">
                New
              </span>
            )}
          </div>
          <p className="mt-6 text-xs font-medium text-ink-subtle">{product.brand}</p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight">{product.name}</h3>
          <p className="mt-1 text-sm text-ink-muted">
            {[
              chosen.colorName,
              chosen.optionLabel ? optionText(chosen.optionLabel) : null,
              chosen.storageGb ? formatStorage(chosen.storageGb) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </Link>

        <SwatchPicker
          name={name}
          swatches={swatches}
          chosen={chosen}
          alternative={alternative}
          onColour={chooseColour}
          onVariant={chooseVariant}
          storageOptions={storageOptions}
          onStorage={chooseStorage}
        />

        {stores && (
          <p className={`mt-3 flex items-start gap-1.5 text-sm ${stores.length ? 'text-ink-muted' : 'text-ink-subtle'}`}>
            <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0">{describeStoreStock({ stores, total: storeLabels?.size ?? 0 })}</span>
          </p>
        )}

        {soldOut ? (
          <p className="mt-4 text-sm text-ink-subtle">
            <s className="text-base font-semibold">{formatPrice(chosen.price)}</s>
            <span className="sr-only">. Out of stock.</span>
          </p>
        ) : (
          <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1" aria-live="polite">
            <span className="text-base font-semibold" data-card-price>{formatPrice(chosen.price)}</span>
            {chosen.mrp > chosen.price && (
              <>
                <s className="text-sm text-ink-subtle">
                  <span className="sr-only">MRP </span>
                  {formatPrice(chosen.mrp)}
                </s>
                <span className="text-xs font-medium text-accent">{discountPercent(chosen)}% off</span>
              </>
            )}
          </p>
        )}
      </div>
      <WishlistButton
        phone={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: heroColour }}
        className="absolute top-8 left-8 sm:top-9 sm:left-9"
      />
      {shownAction && <div className={overlayAction}>{shownAction}</div>}
    </div>
  )
}

function StaticProductCard({ product, startingPrice, displayColour, storeStock, variants, action }: ProductCardProps) {
  const colours = getColours(product)
  const art = getPlaceholderArt(product.slug)
  const storage = getStorageOptionsGb(product)
  const shown = variants ?? product.variants
  // Can't be bought anywhere (in the options shown): say so, don't hide it.
  const soldOut = allSoldOut(shown)
  const goneColours = soldOutColours(product.variants)
  const goneStorage = soldOutStorage(product.variants)
  // Picture a colour that can actually be bought, where there is one.
  const inStockColours = new Set<string | null | undefined>(shown.filter(isInStock).map((variant) => variant.colorName))
  const pictured =
    displayColour ??
    (inStockColours.has(art.featuredColour) || soldOut
      ? art.featuredColour
      : (colours.find((colour) => inStockColours.has(colour.name))?.name ?? art.featuredColour))
  const heroColour = colours.find((colour) => colour.name === pictured)?.hex ?? colours[0]?.hex ?? '#8E8E95'
  const price = startingPrice ?? fromPrice(shown)

  return (
    <div className={hoverLift}>
      <Link
        to={
          displayColour
            ? `${productPath(product.slug)}?colour=${encodeURIComponent(displayColour)}`
            : `${productPath(product.slug)}`
        }
        className="block rounded-3xl border border-line bg-surface p-5 transition duration-500 ease-premium group-hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] sm:p-6"
      >
        <div
          className={`relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl bg-canvas ${
            soldOut ? 'grayscale-[0.6]' : ''
          }`}
        >
          <PhoneVisual
            colorHex={heroColour}
            lensCount={art.lensCount}
              kind={art.kind}
            className={`w-[38%] transition duration-700 ease-premium group-hover:scale-105 ${soldOut ? 'opacity-50' : ''}`}
          />
          {soldOut && (
            <span className="absolute bottom-3 left-3 rounded-full bg-ink/85 px-3 py-1 text-xs font-medium text-canvas">
              Out of stock
            </span>
          )}
        </div>

        <div className="mt-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-subtle">{product.brand}</p>
            <h3 className="mt-1 text-xl font-semibold tracking-tight">{product.name}</h3>
          </div>
          <ul className="flex gap-1.5 pt-1" aria-label={`${colours.length} colours`}>
            {colours.map((colour) => {
              const gone = goneColours.has(colour.name)
              return (
                <li
                  key={colour.name}
                  title={gone ? `${colour.name} · sold out` : colour.name}
                  className={`relative size-3.5 overflow-hidden rounded-full ring-1 ring-black/15 ${gone ? 'opacity-60' : ''}`}
                  style={{ backgroundColor: colour.hex }}
                >
                  <span className="sr-only">{gone ? `${colour.name}, sold out` : colour.name}</span>
                  {gone && (
                    // A slash through the dot: this colour can't be bought right now
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 left-1/2 h-[1.5px] w-[150%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink"
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </div>

        <p className="mt-2 text-sm text-ink-muted">
          {storage.map((size, index) => (
            <span key={size}>
              {index > 0 && ' · '}
              {goneStorage.has(size) ? (
                <s className="text-ink-subtle" title={`${formatStorage(size)} · sold out`}>
                  {formatStorage(size)}
                  <span className="sr-only"> (sold out)</span>
                </s>
              ) : (
                formatStorage(size)
              )}
            </span>
          ))}
        </p>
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
        {soldOut ? (
          <p className="mt-4 text-sm text-ink-subtle">
            <s>
              From <span className="text-base font-semibold">{formatPrice(price)}</span>
            </s>
            <span className="sr-only">. Out of stock.</span>
          </p>
        ) : (
          <p className="mt-4 text-sm">
            From <span className="text-base font-semibold">{formatPrice(price)}</span>
          </p>
        )}
      </Link>
      <WishlistButton
        phone={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: heroColour }}
        className="absolute top-8 left-8 sm:top-9 sm:left-9"
      />
      {action && (
        // Leaves room for the heart on the left; wraps onto two lines on narrow cards.
        <div className={overlayAction}>{typeof action === 'function' ? action(undefined) : action}</div>
      )}
    </div>
  )
}
