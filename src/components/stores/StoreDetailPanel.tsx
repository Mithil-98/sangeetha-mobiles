import { useState } from 'react'
import { Check, Clock, Copy, ExternalLink, MapPin, Phone, ShoppingBag, X } from 'lucide-react'
import { Link } from 'react-router'
import type { LocatorStore, StoreDetail } from '../../types/stores'
import { formatStorage } from '../../utils/catalogueFilters'
import { fullProductName } from '../../utils/productName'
import { STOCK_STYLES, directionsUrl, formatDistance, fullAddress, hoursLines, stockText } from '../../utils/storeLocator'
import type { StockSignals } from '../../utils/stockSignals'
import { PickupPreview } from './PickupPreview'
import { CapabilityChips, HoursBadge, StockSignalChips, TravelLine } from './StoreBadges'
import { productPath } from '../../utils/productPath'

interface StoreDetailPanelProps {
  /** From the list, shown at once while the full detail loads */
  store: LocatorStore
  detail: StoreDetail | undefined
  detailError: boolean
  onRetry: () => void
  /** The option being checked, to show first */
  sku: string | null
  onClose: () => void
  /** "glass" over the 3D globe, "solid" on its own */
  tone?: 'solid' | 'glass'
  /** Urgency, restock and cross-branch notes for the option being checked */
  signals?: StockSignals | null
  /** Open another store (from the cross-branch note) */
  onOpenStore?: (store: LocatorStore) => void
}

const ACTION =
  'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

/** Everything about one store: address, hours, live stock and ways to get there. */
export function StoreDetailPanel({
  store,
  detail,
  detailError,
  onRetry,
  sku,
  onClose,
  tone = 'solid',
  signals = null,
  onOpenStore,
}: StoreDetailPanelProps) {
  const [copied, setCopied] = useState(false)
  const address = fullAddress(store)
  const products = detail?.products ?? []
  const inStock = products.filter((product) => product.units > 0)
  const checked = sku
    ? products.flatMap((product) => product.variants.map((variant) => ({ product, variant }))).find(
        ({ variant }) => variant.sku.toLowerCase() === sku.toLowerCase(),
      )
    : undefined

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${store.name}, ${address}`)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-labelledby="store-detail-heading"
      className={`rounded-3xl border p-5 sm:p-6 ${tone === 'glass' ? 'glass-panel border-white/40' : 'border-line bg-surface'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {store.isSample && (
            <p className="mb-2 inline-block rounded-full bg-[#A86400]/10 px-2.5 py-1 text-[11px] font-medium text-[#A86400]">
              Sample store · fictional development data
            </p>
          )}
          <h2 id="store-detail-heading" className="text-xl font-semibold tracking-tight">
            {store.name}
          </h2>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-muted">
            <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            <span>
              {address}
              {store.distanceKm !== null && <span className="tabular-nums"> · {formatDistance(store.distanceKm)} away</span>}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close store details"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.06] hover:text-ink"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="mt-3 space-y-2 text-xs">
        <HoursBadge hours={store.hours} sample={store.hoursAreSample} />
        <CapabilityChips storeCode={store.storeCode} />
        <TravelLine store={store} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <a href={directionsUrl(store)} target="_blank" rel="noopener noreferrer" className={`${ACTION} border-ink bg-ink text-canvas hover:bg-ink/85`}>
          Get directions <ExternalLink aria-hidden="true" className="size-3.5" />
          <span className="sr-only">(opens Google Maps in a new tab)</span>
        </a>
        <button type="button" onClick={copy} className={`${ACTION} border-line bg-surface hover:border-ink`}>
          {copied ? <Check aria-hidden="true" className="size-3.5 text-[#208356]" /> : <Copy aria-hidden="true" className="size-3.5" />}
          {copied ? 'Copied' : 'Copy address'}
        </button>
        <Link
          to={`/smartphones?store=${store.id}&stock=in`}
          className={`${ACTION} border-line bg-surface hover:border-ink`}
        >
          <ShoppingBag aria-hidden="true" className="size-3.5" /> View phones in stock here
        </Link>
      </div>
      <p className="sr-only" aria-live="polite">
        {copied ? 'Address copied.' : ''}
      </p>

      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="flex items-center gap-1.5 font-medium">
            <Phone aria-hidden="true" className="size-3.5" /> Phone
          </dt>
          <dd className="mt-1 text-ink-muted">
            {!store.phone ? (
              'Not listed'
            ) : store.isSample ? (
              // A made-up sample number: shown, but not a link anyone could dial
              <>
                {store.phone} <span className="text-[#A86400]">· sample number</span>
              </>
            ) : (
              <a href={`tel:${store.phone.replace(/\s/g, '')}`} className="underline underline-offset-4">
                {store.phone}
              </a>
            )}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 font-medium">
            <Clock aria-hidden="true" className="size-3.5" /> Hours
            {store.hoursAreSample && <span className="font-normal text-[#A86400]">· sample hours</span>}
          </dt>
          <dd className="mt-1 text-ink-muted">
            {store.hours ? (
              <ul>
                {hoursLines(store.hours).map((line) => (
                  <li key={line.label}>
                    {line.label}: <span className="tabular-nums">{line.value}</span>
                  </li>
                ))}
              </ul>
            ) : (
              'Not known yet'
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-sm font-semibold">Live stock here</h3>
        {detailError ? (
          <p className="mt-2 text-sm text-ink-muted">
            Stock didn't load.{' '}
            <button type="button" onClick={onRetry} className="underline underline-offset-4">
              Try again
            </button>
          </p>
        ) : !detail ? (
          <div aria-busy="true" className="skeleton mt-3 space-y-2">
            <div className="h-4 w-3/4 rounded-full bg-black/[0.07]" />
            <div className="h-4 w-1/2 rounded-full bg-black/[0.06]" />
          </div>
        ) : (
          <>
            {checked && (
              <p className={`mt-2 flex items-center gap-2 text-sm font-medium ${STOCK_STYLES[checked.variant.level].text}`}>
                <span aria-hidden="true" className={`size-2 rounded-full ${STOCK_STYLES[checked.variant.level].dot}`} />
                {fullProductName(checked.product.brand, checked.product.name)}{' '}
                {[checked.variant.colorName, checked.variant.storageGb ? formatStorage(checked.variant.storageGb) : null]
                  .filter(Boolean)
                  .join(' ')}
                : {stockText(checked.variant)}
              </p>
            )}
            {checked && signals && (
              <div className="mt-2">
                <StockSignalChips signals={signals} onOpenStore={onOpenStore} />
              </div>
            )}
            {checked && (
              <PickupPreview
                store={store}
                units={checked.variant.units}
                itemLabel={`${fullProductName(checked.product.brand, checked.product.name)} ${[
                  checked.variant.colorName,
                  checked.variant.storageGb ? formatStorage(checked.variant.storageGb) : null,
                ]
                  .filter(Boolean)
                  .join(' ')}`}
              />
            )}
            <p className="mt-2 text-sm text-ink-muted">
              {inStock.length} of {products.length} phones in stock
            </p>
            <ul className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1 text-sm">
              {products.map((product) => (
                <li key={product.slug} className="flex items-center justify-between gap-3">
                  <Link to={`${productPath(product.slug)}`} className="min-w-0 truncate hover:underline">
                    {fullProductName(product.brand, product.name)}
                  </Link>
                  <span className={`flex shrink-0 items-center gap-1.5 text-xs ${STOCK_STYLES[product.level].text}`}>
                    <span aria-hidden="true" className={`size-1.5 rounded-full ${STOCK_STYLES[product.level].dot}`} />
                    {stockText(product)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
