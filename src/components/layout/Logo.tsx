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
      className="group flex shrink-0 items-center gap-2.5 text-lg tracking-tight"
      aria-label="Sangeetha Mobiles, home"
    >
      <LogoMark className="size-8 transition duration-500 ease-premium group-hover:rotate-[-6deg]" />
      {/* The words step aside on narrow screens so the header always fits.
          Breakpoints are in rem, so they also respond to a larger text size
          chosen in the browser settings (21rem = 336px at normal size). */}
      <span className="flex items-baseline gap-1.5 max-[21rem]:hidden">
        <span className="font-bold">Sangeetha</span>
        <span className="font-medium text-ink-muted max-[25rem]:hidden">Mobiles</span>
      </span>
    </Link>
  )
}
