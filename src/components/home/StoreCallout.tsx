import { MapPin } from 'lucide-react'
import { mockStores } from '../../data/mockCatalogue'
import { ButtonLink } from '../ui/ButtonLink'
import { Container } from '../layout/Container'
import { Reveal } from '../ui/Reveal'

export function StoreCallout() {
  return (
    <section className="py-14 sm:py-20">
      <Container>
        <Reveal>
          <div className="grid gap-12 rounded-[2rem] border border-line bg-surface p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:p-16">
            <div>
              <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">
                In store
              </p>
              <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">
                See it in person before you buy.
              </h2>
              <p className="mt-4 max-w-lg text-lg text-ink-muted">
                Check which store has your exact colour and storage in stock,
                then reserve it for pickup.
              </p>
              <ButtonLink to="/stores" className="mt-8">
                Find a store
              </ButtonLink>
            </div>

            <ul className="divide-y divide-line rounded-3xl bg-canvas px-6">
              {mockStores.map((store) => (
                <li key={store.id} className="flex items-center gap-4 py-5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface">
                    <MapPin className="size-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <p className="font-medium">{store.city}</p>
                    <p className="text-sm text-ink-muted">{store.name}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </Container>
    </section>
  )
}
