import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import type { Product } from '../../types/catalogue'
import { productPath } from '../../utils/productPath'
import { accessorySpecRows, isAccessory, phoneSpecRows, specNotes } from '../../utils/specs'

interface ProductSpecsSectionProps {
  product: Product
}

/**
 * Real specifications (where verified), the pages they were checked against,
 * and links between accessories and the phones they fit.
 */
export function ProductSpecsSection({ product }: ProductSpecsSectionProps) {
  const accessory = isAccessory(product)
  const specs = product.specs
  const rows = specs
    ? accessory
      ? accessorySpecRows(specs, product.launchedInIndiaOn)
      : phoneSpecRows(specs, product.launchedInIndiaOn)
    : []
  const notes = specNotes(specs)
  const sources = product.specSources ?? []
  const fits = product.compatibleWith ?? []
  const forThisPhone = product.accessories ?? []

  if (!rows.length && !fits.length && !forThisPhone.length) return null

  return (
    <section aria-labelledby="specs-heading" className="min-w-0">
      <h2 id="specs-heading" className="font-semibold">
        Specifications
      </h2>
      {rows.length > 0 && (
        <dl className="mt-4 divide-y divide-line border-y border-line text-sm">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-4 py-3">
              <dt className="text-ink-muted">{row.label}</dt>
              <dd className="text-right font-medium break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {fits.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">{fits.length > 6 ? 'Works with' : 'Made for'}</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {fits.map((phone) => (
              <li key={phone.slug}>
                <Link
                  to={productPath(phone.slug)}
                  className="inline-flex rounded-full border border-line px-3 py-1.5 text-xs font-medium transition hover:border-ink"
                >
                  {phone.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {forThisPhone.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Accessories for this phone</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {forThisPhone.map((item) => (
              <li key={item.slug}>
                <Link
                  to={productPath(item.slug)}
                  className="inline-flex rounded-full border border-line px-3 py-1.5 text-xs font-medium transition hover:border-ink"
                >
                  {item.brand} {item.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {notes.length > 0 && (
        <ul className="mt-4 space-y-1 text-xs text-ink-muted">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-ink-subtle">
        Specs are from public manufacturer and spec pages; anything that could not be verified is left out. Colour
        swatches are close approximations. Prices, offers and stock here are sample data.
      </p>
      {sources.length > 0 && (
        <details className="mt-2 text-xs text-ink-muted">
          <summary className="cursor-pointer font-medium hover:text-ink">Sources ({sources.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {sources.map((source) => (
              <li key={source.url} className="min-w-0">
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex max-w-full items-center gap-1 break-all underline decoration-line underline-offset-2 hover:text-ink"
                >
                  {source.url.replace(/^https?:\/\/(www\.)?/, '')}
                  <ExternalLink aria-hidden="true" className="size-3 shrink-0" />
                </a>
                {source.usedFor && <span className="block text-ink-subtle">{source.usedFor}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
