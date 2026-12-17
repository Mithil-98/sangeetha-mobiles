import { useId } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useProducts, useStores } from '../../hooks/useCatalogue'
import { useRecentlyViewed } from '../../hooks/useRecentlyViewed'
import { storeLabels, storesWithStock } from '../../utils/catalogueFilters'
import { easePremium } from '../../utils/motion'
import { ProductCard } from './ProductCard'

interface RecentlyViewedProps {
  /** Leave out this phone, e.g. the one on the current page */
  exclude?: string
  className?: string
}

const SHOWN = 4

/**
 * Phones opened recently on this device, with today's prices and stock from
 * the catalogue. Shows nothing until something has been viewed.
 */
export function RecentlyViewed({ exclude, className = '' }: RecentlyViewedProps) {
  const headingId = useId()
  const recent = useRecentlyViewed()
  const { data: products } = useProducts('smartphones')
  const stores = useStores()
  const labels = storeLabels(stores.data ?? [])

  const shown = recent.items
    .filter((item) => item.slug !== exclude)
    .map((item) => ({ item, product: products?.find((product) => product.slug === item.slug) }))
    .filter((entry) => entry.product)
    .slice(0, SHOWN)

  if (shown.length === 0) return null

  return (
    <section aria-labelledby={headingId} className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">For you</p>
          <h2 id={headingId} className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            Recently viewed
          </h2>
        </div>
        <button
          type="button"
          onClick={recent.clear}
          className="rounded-full px-3 py-1.5 text-sm font-medium text-ink-muted transition hover:bg-black/5 hover:text-ink"
        >
          Clear<span className="sr-only"> recently viewed phones</span>
        </button>
      </div>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <AnimatePresence initial={false}>
          {shown.map(({ item, product }, index) =>
            product ? (
              <motion.li
                key={item.slug}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.5, ease: easePremium, delay: index * 0.06 }}
              >
                <ProductCard
                  product={product}
                  storeStock={
                    labels.size ? { stores: storesWithStock(product.variants, labels), total: labels.size } : undefined
                  }
                />
              </motion.li>
            ) : null,
          )}
        </AnimatePresence>
      </ul>
    </section>
  )
}
