import { useSyncExternalStore } from 'react'
import { ArrowRight, Check, Eye, Heart, MapPin, Plus } from 'lucide-react'
import { getPlaceholderArt } from '../../config/placeholderArt'
import { useCompare } from '../../hooks/useCompare'
import { toggleWishlist, wishlist } from '../../store/wishlistStore'
import type { ProductSuggestion } from '../../types/search'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import { fullProductName } from '../../utils/productName'
import { PhoneVisual } from '../product/PhoneVisual'

interface SpotlightPreviewProps {
  product: ProductSuggestion
  onOpen: () => void
  onQuickView: () => void
}

const ACTION =
  'inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

/**
 * Desktop Spotlight: the highlighted phone in more detail, beside the list.
 * It follows the highlight as the arrow keys move it.
 */
export function SpotlightPreview({ product, onOpen, onQuickView }: SpotlightPreviewProps) {
  const compare = useCompare()
  const saved = useSyncExternalStore(wishlist.subscribe, wishlist.get)
  const isSaved = saved.some((item) => item.slug === product.slug)
  const name = fullProductName(product.brand, product.name)
  const colour = product.colours[0] ?? '#8E8E95'
  const cities = product.storeCities ?? []
  const comparing = compare.has(product.slug)
  const phone = { slug: product.slug, brand: product.brand, name: product.name, colorHex: colour }

  return (
    <section aria-label={`Preview: ${name}`} className="flex h-full flex-col">
      <div className="flex aspect-[4/3] items-center justify-center rounded-3xl bg-white/50 ring-1 ring-black/[0.05]">
        <PhoneVisual colorHex={colour} lensCount={getPlaceholderArt(product.slug).lensCount}
            kind={getPlaceholderArt(product.slug).kind} className="w-[26%]" />
      </div>
      <p className="mt-4 text-xs font-medium text-ink-muted">{product.brand}</p>
      <h3 className="mt-0.5 font-sans text-xl font-semibold tracking-tight">{product.name}</h3>
      <p className="mt-2">
        <span className="text-lg font-semibold tabular-nums">{formatPrice(product.fromPrice)}</span>
        {product.fromMrp > product.fromPrice && (
          <s className="ml-2 text-sm text-ink-subtle tabular-nums">{formatPrice(product.fromMrp)}</s>
        )}
      </p>
      <ul aria-label={`${product.colourCount} colours`} className="mt-3 flex items-center gap-1.5">
        {product.colours.map((hex) => (
          <li key={hex} className="size-4 rounded-full ring-1 ring-black/15" style={{ backgroundColor: hex }} />
        ))}
        {product.colourCount > product.colours.length && (
          <li className="text-xs text-ink-muted">+{product.colourCount - product.colours.length}</li>
        )}
      </ul>
      {product.storageOptions.length > 0 && (
        <p className="mt-2 text-sm text-ink-muted">{product.storageOptions.map(formatStorage).join(' · ')}</p>
      )}
      <p className={`mt-2 flex items-start gap-1.5 text-sm ${cities.length ? 'text-[#208356]' : 'text-ink-subtle'}`}>
        <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {cities.length ? `In stock in ${cities.join(', ')}` : 'Out of stock at every store'}
      </p>
      <div className="mt-auto flex flex-wrap gap-2 pt-5">
        <button type="button" onClick={onOpen} className={`${ACTION} bg-ink text-canvas ring-ink hover:bg-ink/85`}>
          Open <ArrowRight aria-hidden="true" className="size-3.5" />
        </button>
        <button type="button" onClick={onQuickView} className={`${ACTION} bg-white/70 ring-black/10 hover:bg-white`}>
          <Eye aria-hidden="true" className="size-3.5" /> Quick view
        </button>
        <button
          type="button"
          aria-pressed={comparing}
          onClick={() => compare.toggle(phone)}
          className={`${ACTION} ${comparing ? 'bg-ink text-canvas ring-ink' : 'bg-white/70 ring-black/10 hover:bg-white'}`}
        >
          {comparing ? <Check aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-3.5" />}
          {comparing ? 'Comparing' : 'Compare'}
        </button>
        <button
          type="button"
          aria-pressed={isSaved}
          aria-label={isSaved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
          onClick={() => toggleWishlist(phone)}
          className={`${ACTION} bg-white/70 ring-black/10 hover:bg-white`}
        >
          <Heart aria-hidden="true" className={`size-3.5 ${isSaved ? 'fill-[#B3261E] text-[#B3261E]' : ''}`} />
          {isSaved ? 'Saved' : 'Save'}
        </button>
      </div>
    </section>
  )
}
