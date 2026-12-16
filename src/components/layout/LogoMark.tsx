interface LogoMarkProps {
  className?: string
}

/**
 * Original logo mark: a rounded, phone-shaped tile holding a sound wave,
 * a nod to the name ("Sangeetha" means music). Designed for this portfolio
 * project; it is not the company's official logo.
 * The same artwork is used for the browser tab icon in public/favicon.svg.
 */
export function LogoMark({ className = '' }: LogoMarkProps) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="9" className="fill-ink" />
      <rect x="8" y="13" width="3" height="6" rx="1.5" className="fill-canvas" />
      <rect x="12.5" y="9" width="3" height="14" rx="1.5" className="fill-canvas" />
      <rect x="17" y="11" width="3" height="10" rx="1.5" className="fill-canvas" />
      <rect x="21.5" y="14" width="3" height="4" rx="1.5" fill="#BFA48F" />
    </svg>
  )
}
