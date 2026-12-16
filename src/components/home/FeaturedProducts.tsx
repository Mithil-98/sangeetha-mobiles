import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { mockProducts } from '../../data/mockCatalogue'
import { ProductCard } from '../product/ProductCard'
import { Container } from '../layout/Container'
import { Reveal } from '../ui/Reveal'
import { SectionHeading } from '../ui/SectionHeading'

export function FeaturedProducts() {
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

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {mockProducts.map((product, index) => (
            <Reveal key={product.id} delay={index * 0.08}>
              <ProductCard product={product} />
            </Reveal>
          ))}
        </div>

        <p className="mt-6 text-xs text-ink-subtle">
          Sample development catalogue. Prices are illustrative only.
        </p>
      </Container>
    </section>
  )
}
