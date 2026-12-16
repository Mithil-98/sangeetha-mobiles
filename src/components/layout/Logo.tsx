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
      className="group flex shrink-0 items-center gap-[10px] text-[18px] leading-none tracking-tight"
      aria-label="Sangeetha Mobiles, home"
    >
      <LogoMark className="size-[32px] transition duration-500 ease-premium group-hover:rotate-[-6deg]" />
      {/* The logo is sized in px, like an image, so it looks the same whatever
          text size the browser is set to. "Mobiles" steps aside on narrow phones. */}
      <span className="flex items-baseline gap-[6px]">
        <span className="font-bold">Sangeetha</span>
        <span className="font-medium text-ink-muted max-[399px]:hidden">Mobiles</span>
      </span>
    </Link>
  )
}
