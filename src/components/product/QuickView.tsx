import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { ArrowRight, Check, MapPin, ShoppingBag, X } from 'lucide-react'
import { Link } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import { useCartDrawer } from '../../context/cartDrawerContext'
import { useCart } from '../../hooks/useCart'
import { useRememberViewed } from '../../hooks/useRecentlyViewed'
import { useProduct, useVariantStock } from '../../hooks/useCatalogue'
import { MAX_QUANTITY_PER_ITEM } from '../../store/cartStore'
import { formatStorage } from '../../utils/catalogueFilters'
import { trapFocus } from '../../utils/focusTrap'
import { formatPrice } from '../../utils/formatPrice'
import { easePremium } from '../../utils/motion'
import { tintedCanvas } from '../../utils/pageTint'
import { getColours, getStorageOptionsGb } from '../../utils/product'
import { fullProductName } from '../../utils/productName'
import { soldOutColours } from '../../utils/stock'
import { discountPercent, preferredColour, resolveSelection } from '../../utils/variants'
import { CompareToggle } from '../compare/CompareToggle'
import { PhoneVisual } from './PhoneVisual'
import { ColourSelector, StorageSelector } from './VariantSelector'
import { WishlistButton } from '../wishlist/WishlistButton'
import { StoreStockLink } from '../stores/StoreStockLink'

interface QuickViewProps {
  slug: string
  /** Colour to open on, e.g. the one a colour search matched */
  colour?: string
  /** Goes back to wherever quick view was opened from */
  onClose: () => void
  /** Called before leaving for another page or the cart (e.g. to close search) */
  onLeave?: () => void
}

/**
 * A product's essentials in a panel over the page: pictures, colours,
 * storage, price, stock by store, add to cart and compare. Everything comes
 * from the catalogue and live stock, like the product page.
 */
export function QuickView({ slug, colour: wantedColour, onClose, onLeave }: QuickViewProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const id = useId().replace(/:/g, '')
  const { data: product, isPending, isError, refetch } = useProduct(slug)
  const art = getPlaceholderArt(slug)
  const [choice, setChoice] = useState<{ colour?: string; storage?: number }>({})

  const selection = product
    ? resolveSelection(
        product,
        choice.colour ?? preferredColour(product, wantedColour, art.featuredColour),
        choice.storage === undefined ? null : String(choice.storage),
      )
    : null
  const stock = useVariantStock(selection?.variant.id)
  const { items: cartItems, addToCart } = useCart()
  const { openCart } = useCartDrawer()
  useRememberViewed(
    product && selection
      ? { slug: product.slug, brand: product.brand, name: product.name, colorHex: selection.colour.hex }
      : null,
  )
  const callbacks = useRef({ onClose })
  useEffect(() => {
    callbacks.current = { onClose }
  })

  // Esc and Tab are handled here first, so the page or search underneath
  // neither closes nor takes the focus. Focus goes back where it was.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        callbacks.current.onClose()
      } else if (event.key === 'Tab' && rootRef.current) {
        event.stopPropagation()
        trapFocus(event, rootRef.current)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.body.style.overflow = overflow
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true })
    }
  }, [])

  const leave = () => {
    onLeave?.()
    onClose()
  }

  let body
  if (isPending) {
    body = <QuickViewSkeleton />
  } else if (isError || !product || !selection) {
    body = (
      <div className="px-6 py-16 text-center sm:col-span-2">
        <p className="text-ink-muted">We couldn't load this phone.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 rounded-full border border-line px-5 py-2.5 text-sm font-medium transition hover:border-ink"
        >
          Try again
        </button>
      </div>
    )
  } else {
    const { colour, storageGb, variant, storageForColour } = selection
    const name = fullProductName(product.brand, product.name)
    const discount = discountPercent(variant)
    const soldOut = variant.available <= 0 || (stock.data?.every((row) => row.quantityAvailable <= 0) ?? false)
    const inCart = cartItems.find((item) => item.variantId === variant.id)?.quantity ?? 0
    const atLimit = inCart >= MAX_QUANTITY_PER_ITEM
    const storesWith = stock.data?.filter((row) => row.quantityAvailable > 0) ?? []
    const detailsHref = `/smartphones/${product.slug}?${new URLSearchParams({
      colour: colour.name,
      storage: String(storageGb),
    })}`

    body = (
      <>
        <div
          role="img"
          aria-label={`${name} in ${colour.name}`}
          className="fade-in relative flex aspect-[4/3] shrink-0 items-center justify-center overflow-hidden transition-colors duration-700 ease-premium sm:aspect-auto sm:min-h-full"
          style={{ backgroundColor: tintedCanvas(colour.hex) }}
        >
          <motion.div
            key={colour.hex}
            className={`h-[72%] sm:h-[58%] ${soldOut ? 'opacity-60 grayscale-[0.5]' : ''}`}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: easePremium }}
          >
            <PhoneVisual colorHex={colour.hex} lensCount={art.lensCount} className="h-full" />
          </motion.div>
        </div>

        <div className="fade-in flex min-w-0 flex-col gap-6 p-6 sm:p-8">
          <div className="pr-10">
            <p className="text-sm font-medium text-ink-subtle">{product.brand}</p>
            <h2 id={`${id}-title`} className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
              {product.name}
            </h2>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1" aria-live="polite">
              <span className={`text-2xl font-semibold tracking-tight ${soldOut ? 'text-ink-subtle line-through' : ''}`}>
                {formatPrice(variant.price)}
              </span>
              {discount > 0 && !soldOut && (
                <>
                  <span className="text-sm text-ink-subtle line-through">
                    <span className="sr-only">Maximum retail price </span>
                    {formatPrice(variant.mrp)}
                  </span>
                  <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent">
                    {discount}% off
                  </span>
                </>
              )}
              <span className="sr-only">
                {colour.name}, {formatStorage(storageGb)}
                {soldOut ? ', out of stock' : ''}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-ink-subtle">Sample development price, not a real offer.</p>
          </div>

          <ColourSelector
            name={`${id}-colour`}
            colours={getColours(product)}
            selected={colour.name}
            onSelect={(next) => setChoice((current) => ({ ...current, colour: next }))}
            soldOut={soldOutColours(product.variants)}
          />

          <StorageSelector
            name={`${id}-storage`}
            options={getStorageOptionsGb(product)}
            available={storageForColour}
            selected={storageGb}
            onSelect={(size) => setChoice((current) => ({ ...current, colour: colour.name, storage: size }))}
            soldOut={product.variants
              .filter((v) => v.colorName === colour.name && v.available <= 0 && v.storageGb !== null)
              .map((v) => v.storageGb as number)}
          />

          <p className="flex items-start gap-2 text-sm text-ink-muted" aria-live="polite">
            <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0">
              {stock.isPending
                ? 'Checking stores…'
                : stock.isError
                  ? 'Stock information is unavailable right now.'
                  : storesWith.length === 0
                    ? 'Not in stock at any store right now.'
                    : `In stock at ${storesWith.length} of ${stock.data?.length ?? 0} stores: ${storesWith
                        .map((row) => row.store.city)
                        .join(', ')}`}
            </span>
          </p>

          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={soldOut || atLimit}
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
                leave()
                openCart()
              }}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-3.5 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
            >
              <ShoppingBag aria-hidden="true" className="size-4" />
              {soldOut ? 'Out of stock' : 'Add to cart'}
            </button>
            {(atLimit || inCart > 0) && (
              <p className="flex items-center justify-center gap-1.5 text-center text-xs text-ink-muted">
                <Check aria-hidden="true" className="size-3.5" strokeWidth={2} />
                {atLimit
                  ? `All ${MAX_QUANTITY_PER_ITEM} you can buy are in your cart.`
                  : `${inCart} already in your cart.`}
              </p>
            )}
            <div className="grid grid-cols-1 gap-3">
              <WishlistButton
                look="page"
                phone={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: variant.colorHex }}
              />
              <CompareToggle
                look="page"
                item={{ slug: product.slug, brand: product.brand, name: product.name, colorHex: variant.colorHex }}
              />
            </div>
          </div>

          <StoreStockLink sku={variant.sku} onClick={leave} className="self-start" />
          <Link
            to={detailsHref}
            onClick={leave}
            className="group inline-flex items-center gap-1.5 self-start text-sm font-medium text-ink underline-offset-4 hover:underline"
          >
            See full details
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform duration-300 ease-premium group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </>
    )
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center font-ui sm:items-center sm:p-6">
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 bg-ink/30"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        ref={rootRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={product ? `${id}-title` : undefined}
        aria-label={product ? undefined : 'Quick view'}
        aria-busy={isPending}
        className="relative flex max-h-[92svh] flex-col w-full overflow-y-auto overscroll-contain rounded-t-[2rem] bg-canvas shadow-2xl sm:max-h-[min(46rem,88vh)] sm:grid sm:max-w-3xl sm:grid-cols-[1fr_1.1fr] sm:rounded-[2rem]"
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.32, ease: easePremium }}
      >
        {body}
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-4 right-4 inline-flex size-10 items-center justify-center rounded-full bg-white/80 text-ink shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
        >
          <X aria-hidden="true" className="size-5" strokeWidth={2} />
        </button>
      </motion.div>
    </div>,
    document.body,
  )
}

/** Grey placeholder shaped like the quick view while the phone loads. */
function QuickViewSkeleton() {
  return (
    <>
      <div aria-hidden="true" className="aspect-[4/3] shrink-0 skeleton bg-surface sm:aspect-auto sm:min-h-[28rem]" />
      <div aria-hidden="true" className="flex skeleton flex-col gap-4 p-6 sm:p-8">
        <div className="h-4 w-16 rounded-full bg-line" />
        <div className="h-8 w-56 max-w-full rounded-full bg-line" />
        <div className="h-7 w-32 rounded-full bg-line" />
        <div className="mt-4 flex gap-3">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="size-10 rounded-full bg-line" />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="h-12 rounded-2xl bg-line" />
          <div className="h-12 rounded-2xl bg-line" />
        </div>
        <div className="mt-2 h-12 rounded-full bg-line" />
      </div>
      <span className="sr-only">Loading phone…</span>
    </>
  )
}
