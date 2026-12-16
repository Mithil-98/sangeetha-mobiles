import { Link } from 'react-router'
import { LogoMark } from './LogoMark'

/**
 * Site logo: the mark plus the text wordmark, linking to the homepage.
 * An original design for this portfolio project, not the company's official logo.
 */
export function Logo() {
  return (
    <Link
      to="/"
      className="group flex items-center gap-2.5 text-lg tracking-tight"
      aria-label="Sangeetha Mobiles, home"
    >
      <LogoMark className="size-8 transition duration-500 ease-premium group-hover:rotate-[-6deg]" />
      <span className="flex items-baseline gap-1.5">
        <span className="font-bold">Sangeetha</span>
        <span className="font-medium text-ink-muted">Mobiles</span>
      </span>
    </Link>
  )
}
