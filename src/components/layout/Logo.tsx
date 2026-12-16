import { Link } from 'react-router'

/**
 * Text wordmark for the site. This is an original placeholder design for a
 * portfolio project, not the company's official logo.
 */
export function Logo() {
  return (
    <Link
      to="/"
      className="flex items-baseline gap-1.5 text-lg tracking-tight"
      aria-label="Sangeetha Mobiles, home"
    >
      <span className="font-bold">Sangeetha</span>
      <span className="font-medium text-ink-muted">Mobiles</span>
    </Link>
  )
}
