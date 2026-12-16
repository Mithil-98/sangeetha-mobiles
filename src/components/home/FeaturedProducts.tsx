import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { useProducts } from '../../hooks/useCatalogue'
import type { Product } from '../../types/catalogue'
import { ProductCard } from '../product/ProductCard'
import { ProductCardSkeleton } from '../product/ProductCardSkeleton'
import { Container } from '../layout/Container'
import { ErrorState } from '../ui/ErrorState'
import { Reveal } from '../ui/Reveal'
import { SectionHeading } from '../ui/SectionHeading'

const FEATURED_COUNT = 3

// Hand-picked flagships for the homepage, in display order.
const FEATURED_SLUGS = ['apple-iphone-17-pro', 'samsung-galaxy-s25-ultra', 'google-pixel-10-pro']

/** The hand-picked phones; if some are missing, the gaps are filled from the catalogue. */
function pickFeatured(products: Product[]): Product[] {
  const picked = FEATURED_SLUGS.map((slug) => products.find((p) => p.slug === slug)).filter(
    (product): product is Product => product !== undefined,
  )
  const rest = products.filter((product) => !picked.includes(product))
  return [...picked, ...rest].slice(0, FEATURED_COUNT)
}

export function FeaturedProducts() {
  const { data: products, isPending, isError, refetch } = useProducts('smartphones')

  return (
    <section className="py-14 sm:py-20">
      <Container>
        <Reveal>
          <SectionHeading
            eyebrow="Featured"
            title="This season's favourites"
            description="Every colour and storage option, side by side."
            action={
              <Link
                to="/smartphones"
                className="group inline-flex items-center gap-2 text-sm font-medium"
              >
                View all smartphones
                <ArrowRight className="size-4 transition duration-300 ease-premium group-hover:translate-x-1" />
              </Link>
            }
          />
        </Reveal>

        <div className="mt-12">
          {isError ? (
            <ErrorState message="We couldn't load the featured phones." onRetry={() => refetch()} />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy={isPending}>
              {isPending
                ? Array.from({ length: FEATURED_COUNT }, (_, index) => (
                    <ProductCardSkeleton key={index} />
                  ))
                : pickFeatured(products).map((product, index) => (
                    <Reveal key={product.id} delay={index * 0.08}>
                      <ProductCard product={product} />
                    </Reveal>
                  ))}
            </div>
          )}
        </div>

        <p className="mt-6 text-xs text-ink-subtle">
          Sample development catalogue. Prices are illustrative only.
        </p>
      </Container>
    </section>
  )
}
