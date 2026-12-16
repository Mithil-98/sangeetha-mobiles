import { Link } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'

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
      <Link
        to="/"
        className="mt-10 inline-flex rounded-full bg-ink px-7 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
      >
        Back to home
      </Link>
    </Container>
  )
}
