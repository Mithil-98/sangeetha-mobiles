import type { LucideIcon } from 'lucide-react'
import { Layers, ShieldCheck, Store, Truck } from 'lucide-react'
import { Container } from '../layout/Container'
import { Reveal } from '../ui/Reveal'

interface Feature {
  title: string
  description: string
  icon: LucideIcon
}

// What this shopping experience is designed to offer.
const features: Feature[] = [
  { title: 'Compare every variant', description: 'Colour, storage and price, side by side.', icon: Layers },
  { title: 'Live store stock', description: 'Know what is available before you visit.', icon: Store },
  { title: 'Store pickup', description: 'Reserve online, collect in store.', icon: Truck },
  { title: 'Secure checkout', description: 'Payments built with security first.', icon: ShieldCheck },
]

export function FeatureHighlights() {
  return (
    <section className="border-t border-line py-16 sm:py-20">
      <Container>
        <ul className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => (
            <Reveal as="li" key={feature.title} delay={index * 0.08}>
                <feature.icon className="size-6" strokeWidth={1.5} />
                <h3 className="mt-4 font-semibold tracking-tight">{feature.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{feature.description}</p>
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  )
}
