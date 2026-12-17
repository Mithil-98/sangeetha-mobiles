import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Link } from 'react-router'

interface IconButtonProps extends ComponentPropsWithoutRef<'button'> {
  /** Read aloud by screen readers, because the button shows only an icon. */
  label: string
  children: ReactNode
}

/**
 * A round, icon-only button used in the header. Sized in px so the header
 * keeps its layout when the browser text size is increased.
 */
const iconClasses =
  'relative inline-flex size-[40px] items-center justify-center rounded-full text-ink transition duration-300 ease-premium hover:bg-ink/5'

export function IconButton({
  label,
  children,
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`${iconClasses} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}

interface IconLinkProps {
  to: string
  label: string
  children: ReactNode
  className?: string
}

/** Looks like IconButton, but goes to another page. */
export function IconLink({ to, label, children, className = '' }: IconLinkProps) {
  return (
    <Link to={to} aria-label={label} className={`${iconClasses} ${className}`}>
      {children}
    </Link>
  )
}
