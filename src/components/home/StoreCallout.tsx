import { MapPin } from 'lucide-react'
import { useStores } from '../../hooks/useCatalogue'
import { ButtonLink } from '../ui/ButtonLink'
import { Container } from '../layout/Container'
import { Reveal } from '../ui/Reveal'

export function StoreCallout() {
  const { data: stores, isPending, isError } = useStores()

  return (
    <section className="py-14 sm:py-20">
      <Container>
        <Reveal>
          <div className="grid gap-12 rounded-[2rem] border border-line bg-surface p-6 min-[25rem]:p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:p-16 [&>*]:min-w-0">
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

            <ul className="divide-y divide-line rounded-3xl bg-canvas px-6" aria-busy={isPending}>
              {isPending &&
                Array.from({ length: 3 }, (_, index) => (
                  <li key={index} aria-hidden="true" className="flex animate-pulse items-center gap-4 py-5">
                    <span className="size-10 rounded-full bg-surface" />
                    <span className="h-4 w-40 max-w-full rounded-full bg-line" />
                  </li>
                ))}
              {isError && (
                <li className="py-5 text-sm text-ink-muted">Store list unavailable right now.</li>
              )}
              {stores?.map((store) => (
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
