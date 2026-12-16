import type { ReactNode } from 'react'
import { Link } from 'react-router'

type Variant = 'primary' | 'secondary' | 'inverted' | 'outline-inverted'

const variantClasses: Record<Variant, string> = {
  primary: 'bg-ink text-canvas hover:bg-ink/85',
  secondary: 'border border-line bg-surface text-ink hover:border-ink',
  // For use on dark backgrounds
  inverted: 'bg-canvas text-ink hover:bg-canvas/85',
  'outline-inverted': 'border border-canvas/25 text-canvas hover:border-canvas',
}

interface ButtonLinkProps {
  to: string
  variant?: Variant
  children: ReactNode
  className?: string
}

/** A link that looks like a button: the site's standard call to action. */
export function ButtonLink({
  to,
  variant = 'primary',
  children,
  className = '',
}: ButtonLinkProps) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-medium transition duration-300 ease-premium ${variantClasses[variant]} ${className}`}
    >
      {children}
    </Link>
  )
}
