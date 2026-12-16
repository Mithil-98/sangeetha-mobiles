import { isRouteErrorResponse, useRouteError } from 'react-router'
import { PageTitle } from '../components/PageTitle'

/**
 * Last-resort page shown if something crashes while showing a page.
 * It deliberately avoids the header and footer, in case they caused the error.
 */
export function RouteErrorPage() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : 'An unexpected error occurred.'

  // Log the details for developers; never show raw errors to visitors.
  console.error(error)

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 px-6 text-center">
      <PageTitle title="Something went wrong" />
      <h1 className="text-3xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="text-ink-muted">{message}</p>
      <a
        href="/"
        className="rounded-full bg-ink px-7 py-3 text-sm font-medium text-canvas"
      >
        Reload the homepage
      </a>
    </main>
  )
}
