import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'
import { ButtonLink } from '../components/ui/ButtonLink'

interface ComingSoonPageProps {
  title: string
  description: string
}

/** Placeholder for pages we have not built yet. */
export function ComingSoonPage({ title, description }: ComingSoonPageProps) {
  return (
    <Container className="py-24 sm:py-32">
      <PageTitle title={title} />
      <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">
        Coming soon
      </p>
      <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-6xl">
        {title}
      </h1>
      <p className="mt-6 max-w-xl text-lg text-ink-muted">{description}</p>
      <ButtonLink to="/" className="mt-10">
        Back to home
      </ButtonLink>
    </Container>
  )
}
