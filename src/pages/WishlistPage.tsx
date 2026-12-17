import { AnimatePresence, motion } from 'motion/react'
import { Heart, X } from 'lucide-react'
import { PageTitle } from '../components/PageTitle'
import { CompareToggle } from '../components/compare/CompareToggle'
import { Container } from '../components/layout/Container'
import { ProductCard } from '../components/product/ProductCard'
import { ProductCardSkeleton } from '../components/product/ProductCardSkeleton'
import { ButtonLink } from '../components/ui/ButtonLink'
import { ErrorState } from '../components/ui/ErrorState'
import { useProducts, useStores } from '../hooks/useCatalogue'
import { useWishlist } from '../hooks/useWishlist'
import { storeLabels, storesWithStock } from '../utils/catalogueFilters'
import { easePremium } from '../utils/motion'
import { fullProductName } from '../utils/productName'

/**
 * The phones saved with the heart button. Only which phones were saved is
 * kept on the device: prices and stock shown here come fresh from the
 * catalogue.
 */
export function WishlistPage() {
  const wishlist = useWishlist()
  const { data: products, isPending, isError, refetch } = useProducts('smartphones')
  const stores = useStores()
  const labels = storeLabels(stores.data ?? [])

  const saved = wishlist.items.map((item) => ({ item, product: products?.find((p) => p.slug === item.slug) }))
  const found = saved.filter((entry) => entry.product)
  // Saved earlier but no longer in the catalogue
  const missing = products ? saved.filter((entry) => !entry.product) : []
  const count = wishlist.items.length

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Wishlist" />

      <header className="max-w-2xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">Saved for later</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight max-[22rem]:text-3xl sm:text-6xl">Wishlist</h1>
        <p className="mt-4 text-lg text-ink-muted" aria-live="polite">
          {count === 0
            ? 'Phones you save with the heart appear here.'
            : `${count} saved ${count === 1 ? 'phone' : 'phones'}, with today's prices and stock.`}
        </p>
        <p className="mt-2 text-sm text-ink-subtle">Saved on this device only.</p>
      </header>

      {count === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: easePremium }}
          className="mt-12 rounded-3xl border border-line bg-surface px-6 py-16 text-center"
        >
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-canvas ring-1 ring-line">
            <Heart aria-hidden="true" className="size-6 text-ink-muted" strokeWidth={1.75} />
          </span>
          <h2 className="mt-5 text-xl font-semibold tracking-tight">Nothing saved yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-ink-muted">
            Tap the heart on any phone to keep it here while you decide.
          </p>
          <ButtonLink to="/smartphones" className="mt-6">
            Browse smartphones
          </ButtonLink>
        </motion.div>
      ) : isError ? (
        <div className="mt-12">
          <ErrorState message="We couldn't load your saved phones." onRetry={() => refetch()} />
        </div>
      ) : isPending ? (
        <div className="mt-12 grid gap-6 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading saved phones">
          {Array.from({ length: Math.min(count, 3) }, (_, index) => (
            <ProductCardSkeleton key={index} />
          ))}
        </div>
      ) : (
        <>
          <motion.ul layout className="mt-12 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {found.map(({ product }) =>
                product ? (
                  <motion.li
                    key={product.slug}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.4, ease: easePremium }}
                  >
                    <ProductCard
                      product={product}
                      storeStock={
                        labels.size ? { stores: storesWithStock(product.variants, labels), total: labels.size } : undefined
                      }
                      action={
                        <CompareToggle
                          item={{
                            slug: product.slug,
                            brand: product.brand,
                            name: product.name,
                            colorHex: product.variants[0]?.colorHex ?? null,
                          }}
                        />
                      }
                    />
                  </motion.li>
                ) : null,
              )}
            </AnimatePresence>
          </motion.ul>

          {missing.length > 0 && (
            <ul className="mt-8 flex flex-col gap-2">
              {missing.map(({ item }) => (
                <li
                  key={item.slug}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 text-sm"
                >
                  <span className="min-w-0 text-ink-muted">
                    {fullProductName(item.brand, item.name)} is no longer in the catalogue.
                  </span>
                  <button
                    type="button"
                    onClick={() => wishlist.remove(item.slug)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 font-medium transition hover:bg-black/5"
                  >
                    <X aria-hidden="true" className="size-4" />
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Container>
  )
}
