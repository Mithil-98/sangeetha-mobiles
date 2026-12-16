import type { LucideIcon } from 'lucide-react'
import { ArrowUpRight, Headphones, Percent, Smartphone, Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { Container } from '../layout/Container'
import { Reveal } from '../ui/Reveal'
import { SectionHeading } from '../ui/SectionHeading'

interface Category {
  title: string
  description: string
  href: string
  icon: LucideIcon
}

const categories: Category[] = [
  { title: 'Smartphones', description: 'Flagships and everyday favourites', href: '/smartphones', icon: Smartphone },
  { title: 'Accessories', description: 'Cases, chargers and audio', href: '/accessories', icon: Headphones },
  { title: 'New arrivals', description: 'The latest launches', href: '/new', icon: Sparkles },
  { title: 'Offers', description: 'Deals and bank offers', href: '/offers', icon: Percent },
]

export function CategorySection() {
  return (
    <section className="py-14 sm:py-20">
      <Container>
        <Reveal>
          <SectionHeading eyebrow="Browse" title="Shop by category" />
        </Reveal>

        <ul className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {categories.map((category, index) => (
            <Reveal as="li" key={category.href} delay={index * 0.08}>
                <Link
                  to={category.href}
                  className="group flex h-full flex-col justify-between gap-10 rounded-3xl border border-line bg-surface p-5 sm:gap-16 sm:p-6 transition duration-500 ease-premium hover:border-ink"
                >
                  <div className="flex items-start justify-between">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-canvas">
                      <category.icon className="size-5" strokeWidth={1.75} />
                    </span>
                    <ArrowUpRight className="size-5 text-ink-subtle transition duration-500 ease-premium group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{category.title}</h3>
                    <p className="mt-1 text-sm text-ink-muted">{category.description}</p>
                  </div>
                </Link>
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  )
}
