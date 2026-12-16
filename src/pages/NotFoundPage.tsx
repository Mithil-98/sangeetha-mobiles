import { Link } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { Container } from '../components/layout/Container'

/** Shown for any address that does not match a page. */
export function NotFoundPage() {
  return (
    <Container className="py-24 sm:py-32">
      <PageTitle title="Page not found" />
      <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">
        Error 404
      </p>
      <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-6xl">
        This page doesn't exist
      </h1>
      <p className="mt-6 max-w-xl text-lg text-ink-muted">
        The link may be broken, or the page may have moved.
      </p>
      <Link
        to="/"
        className="mt-10 inline-flex rounded-full bg-ink px-7 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
      >
        Back to home
      </Link>
    </Container>
  )
}
