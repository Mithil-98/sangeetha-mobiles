import { useState } from 'react'
import { Eye, EyeOff, Heart, MapPin } from 'lucide-react'
import { Link } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import { useCardGestures } from '../../hooks/useCardGestures'
import { toggleWishlist } from '../../store/wishlistStore'
import type { Product, ProductVariant } from '../../types/catalogue'
import type { MatchInfo, Xray } from '../../types/search'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import type { PriceView } from '../../utils/pricingSamples'
import { EMI_MONTHS, exchangeApplies, monthlyPrice, priceAfterExchange } from '../../utils/pricingSamples'
import { fullProductName } from '../../utils/productName'
import { closestAvailable, colourKey, initialVariant, swatchesOf, variantForColour } from '../../utils/searchCard'
import { describeStock } from '../../utils/stock'
import { CompareToggle } from '../compare/CompareToggle'
import { StoreStockLink } from '../stores/StoreStockLink'
import { PhoneVisual } from '../product/PhoneVisual'
import { WishlistButton } from '../wishlist/WishlistButton'

interface SearchResultCardProps {
  product: Product
  /** The options matching the page's filters (swatches use these) */
  variants: ProductVariant[]
  priceView: PriceView
  matchInfo?: MatchInfo
  /** Store id -> short name */
  storeLabels: Map<number, string>
  onQuickView: (colour: string | undefined) => void
  onDismiss: () => void
  onOpen: (variant: ProductVariant) => void
  /** Says a gesture's result to screen readers */
  onAnnounce: (message: string) => void
}

function stockLine(variant: ProductVariant, labels: Map<number, string>): string {
  if (variant.available <= 0) return 'Out of stock at every store'
  const stores = variant.inStockAt.map((id) => labels.get(id)).filter(Boolean)
  const where = stores.length ? ` · ${stores.join(', ')}` : ''
  return `${describeStock(variant.available)}${where}`
}

/**
 * A search result with live colour swatches: choosing a colour swaps the
 * picture, price and real stock for that option. When the chosen option is
 * sold out everywhere, the closest one that can be bought is highlighted.
 */
export function SearchResultCard({
  product,
  variants,
  priceView,
  matchInfo,
  storeLabels,
  onQuickView,
  onDismiss,
  onOpen,
  onAnnounce,
}: SearchResultCardProps) {
  const options = variants.length ? variants : product.variants
  const swatches = swatchesOf(options)
  const art = getPlaceholderArt(product.slug)
  const [chosenKey, setChosenKey] = useState<string | null>(null)
  // An exact SKU search shows that very option first, even when it's sold out.
  const skuVariant = matchInfo?.matchedSku ? options.find((variant) => variant.sku === matchInfo.matchedSku) : undefined
  const chosen =
    (chosenKey ? variantForColour(options, chosenKey) : undefined) ?? skuVariant ?? initialVariant(options)
  const alternative = chosen ? closestAvailable(options, chosen) : undefined
  const name = fullProductName(product.brand, product.name)
  const heroColour = chosen?.colorHex ?? swatches[0]?.hex ?? '#8E8E95'
  const soldOut = !chosen || chosen.available <= 0
  const href = chosen?.colorName
    ? `/smartphones/${product.slug}?colour=${encodeURIComponent(chosen.colorName)}${chosen.storageGb ? `&storage=${chosen.storageGb}` : ''}`
    : `/smartphones/${product.slug}`

  const gestures = useCardGestures({
    onSwipeRight: () => {
      const result = toggleWishlist({ slug: product.slug, brand: product.brand, name: product.name, colorHex: heroColour })
      onAnnounce(result === 'added' ? `Saved ${name} to your wishlist.` : `Removed ${name} from your wishlist.`)
    },
    onSwipeLeft: onDismiss,
    onLongPress: () => onQuickView(chosen?.colorName ?? undefined),
  })

  if (!chosen) return null
  const storageSizes = [...new Set(options.filter((v) => colourKey(v.colorName) === colourKey(chosen.colorName)).map((v) => v.storageGb))]
    .filter((size): size is number => size !== null)
    .sort((a, b) => a - b)

  return (
    <div className="relative">
      {/* What a swipe will do, revealed behind the card as it moves */}
      {gestures.enabled && gestures.offset !== 0 && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center rounded-3xl px-8 text-sm font-medium ${
            gestures.offset > 0 ? 'justify-start bg-[#208356]/15 text-[#208356]' : 'justify-end bg-ink/10 text-ink-muted'
          }`}
        >
          {gestures.offset > 0 ? (
            <span className="inline-flex items-center gap-2">
              <Heart className="size-4" /> Wishlist
            </span>
          ) : (
            <span className="inline-flex items-center gap-2">
              Hide <EyeOff className="size-4" />
            </span>
          )}
        </div>
      )}
      <div
        {...gestures.handlers}
        style={gestures.enabled ? { transform: `translateX(${gestures.offset}px)`, touchAction: 'pan-y' } : undefined}
        className={`group relative rounded-3xl border border-line bg-surface p-5 transition-[box-shadow,translate] duration-500 ease-premium hover:shadow-[0_24px_48px_-24px_rgba(0,0,0,0.25)] sm:p-6 ${
          gestures.offset === 0 ? 'transition-transform' : ''
        }`}
      >
        <Link to={href} draggable={false} onClick={() => onOpen(chosen)} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
          <div
            className={`relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-2xl bg-canvas ${
              soldOut ? 'grayscale-[0.6]' : ''
            }`}
          >
            <PhoneVisual
              colorHex={heroColour}
              lensCount={art.lensCount}
              className={`w-[38%] transition duration-700 ease-premium group-hover:scale-105 ${soldOut ? 'opacity-50' : ''}`}
            />
            <span
              className={`absolute bottom-3 left-3 rounded-full px-3 py-1 text-xs font-medium ${
                soldOut ? 'bg-ink/85 text-canvas' : chosen.available <= 3 ? 'bg-[#A86400] text-white' : 'bg-[#208356] text-white'
              }`}
            >
              {describeStock(chosen.available)}
            </span>
          </div>
          <p className="mt-6 text-xs font-medium text-ink-subtle">{product.brand}</p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight">{product.name}</h3>
          <p className="mt-1 text-sm text-ink-muted">
            {[chosen.colorName, chosen.storageGb ? formatStorage(chosen.storageGb) : null].filter(Boolean).join(' · ')}
          </p>
        </Link>

        {swatches.length > 0 && (
          <div role="radiogroup" aria-label={`Colours of ${name}`} className="mt-4 flex flex-wrap gap-2">
            {swatches.map((swatch) => {
              const selected = colourKey(chosen.colorName) === swatch.key
              const suggested = alternative && colourKey(alternative.colorName) === swatch.key && !selected
              return (
                <button
                  key={swatch.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${swatch.name}${swatch.inStock ? '' : ', sold out'}${suggested ? ', in stock' : ''}`}
                  title={swatch.inStock ? swatch.name : `${swatch.name} · sold out`}
                  onClick={() => setChosenKey(swatch.key)}
                  className={`relative size-7 rounded-full ring-1 ring-black/15 transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    selected ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                  } ${suggested ? 'ring-2 ring-[#208356] ring-offset-2 ring-offset-surface' : ''} ${swatch.inStock ? '' : 'opacity-60'}`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {!swatch.inStock && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 left-1/2 h-[1.5px] w-[120%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink"
                    />
                  )}
                </button>
              )
            })}
          </div>
        )}

        {alternative && (
          <p className="mt-3 text-sm text-ink-muted">
            Sold out in {chosen.colorName}.{' '}
            <button
              type="button"
              onClick={() => setChosenKey(colourKey(alternative.colorName))}
              className="font-medium text-[#208356] underline underline-offset-4"
            >
              {[alternative.colorName, alternative.storageGb ? formatStorage(alternative.storageGb) : null].filter(Boolean).join(' ')} is in stock
            </button>
          </p>
        )}

        {storageSizes.length > 1 && (
          <p className="mt-2 text-sm text-ink-subtle">Also in {storageSizes.filter((s) => s !== chosen.storageGb).map(formatStorage).join(', ')}</p>
        )}

        <p className={`mt-3 flex items-start gap-1.5 text-sm ${soldOut ? 'text-ink-subtle' : 'text-ink-muted'}`}>
          <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
          <span className="min-w-0">{stockLine(chosen, storeLabels)}</span>
        </p>

        <StoreStockLink sku={chosen.sku} className="mt-2 text-xs" />

        <PriceLine variant={chosen} categorySlug={product.categorySlug} view={priceView} soldOut={soldOut} />

        {matchInfo && matchInfo.tags.length > 0 && (
          <ul aria-label="Why it matched" className="mt-3 flex flex-wrap gap-1.5">
            {matchInfo.tags.map((tag) => (
              <li key={tag} className="rounded-full bg-canvas px-2.5 py-1 text-xs text-ink-muted ring-1 ring-line">
                {tag}
              </li>
            ))}
          </ul>
        )}

        {matchInfo?.xray && <XrayBars xray={matchInfo.xray} />}

        <div className="absolute top-8 right-8 left-[4.75rem] flex flex-wrap justify-end gap-2 sm:top-9 sm:right-9 sm:left-[5rem]">
          <button
            type="button"
            aria-label={`Quick view of ${name}`}
            aria-haspopup="dialog"
            onClick={() => onQuickView(chosen.colorName ?? undefined)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-medium text-ink shadow-sm ring-1 ring-black/10 backdrop-blur-md transition duration-300 ease-premium hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Eye aria-hidden="true" className="size-3.5" strokeWidth={2} />
            Quick view
          </button>
          <CompareToggle item={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: heroColour }} />
        </div>
        <WishlistButton
          phone={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: heroColour }}
          className="absolute top-8 left-8 sm:top-9 sm:left-9"
        />
        <button
          type="button"
          onClick={onDismiss}
          className="mt-4 inline-flex items-center gap-1.5 text-xs text-ink-subtle underline-offset-4 hover:text-ink hover:underline"
        >
          <EyeOff aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          Hide for this visit
        </button>
      </div>
    </div>
  )
}

function PriceLine({
  variant,
  categorySlug,
  view,
  soldOut,
}: {
  variant: ProductVariant
  categorySlug: string
  view: PriceView
  soldOut: boolean
}) {
  const mrp = variant.mrp > variant.price ? <s className="ml-2 text-ink-subtle">{formatPrice(variant.mrp)}</s> : null
  return (
    <div className={`mt-4 text-sm ${soldOut ? 'text-ink-subtle' : ''}`}>
      <p>
        <span className="text-base font-semibold">{formatPrice(variant.price)}</span>
        {mrp}
      </p>
      {view === 'monthly' && (
        <p className="mt-1 text-ink-muted">
          or <span className="font-medium text-ink">{formatPrice(monthlyPrice(variant.price))}/month</span> · sample EMI, {EMI_MONTHS}{' '}
          months
        </p>
      )}
      {view === 'exchange' &&
        (exchangeApplies(variant.price, categorySlug) ? (
          <p className="mt-1 text-ink-muted">
            <span className="font-medium text-ink">{formatPrice(priceAfterExchange(variant.price, categorySlug))}</span> after a sample
            exchange
          </p>
        ) : (
          <p className="mt-1 text-ink-subtle">Sample exchange doesn't apply</p>
        ))}
    </div>
  )
}

const XRAY_PARTS: { key: keyof Xray; label: string; weight: number }[] = [
  { key: 'tsvectorScore', label: 'Text', weight: 1 },
  { key: 'trgmScore', label: 'Spelling', weight: 0.6 },
  { key: 'nameMatch', label: 'Name', weight: 1 },
  { key: 'skuBoost', label: 'SKU', weight: 1 },
]

/** Dev-only: how this result was scored. */
function XrayBars({ xray }: { xray: Xray }) {
  const total = Math.max(xray.totalScore, 0.0001)
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-line p-3 font-mono text-[11px] text-ink-muted">
      <p className="flex justify-between">
        <span>X-ray</span>
        <span>total {xray.totalScore.toFixed(3)}</span>
      </p>
      <ul className="mt-2 space-y-1">
        {XRAY_PARTS.map((part) => {
          const raw = Number(xray[part.key]) || 0
          const share = Math.min(1, (raw * part.weight) / total)
          return (
            <li key={part.key} className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2">
              <span>{part.label}</span>
              <span className="h-1.5 overflow-hidden rounded-full bg-canvas">
                <span className="block h-full rounded-full bg-ink/60" style={{ width: `${share * 100}%` }} />
              </span>
              <span className="text-right">{raw.toFixed(2)}</span>
            </li>
          )
        })}
        <li>Synonym: {xray.synonymHit ? 'yes (+0.15)' : 'no'}</li>
      </ul>
    </div>
  )
}
