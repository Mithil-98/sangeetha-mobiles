import type { ComponentPropsWithoutRef, ReactNode } from 'react'

interface IconButtonProps extends ComponentPropsWithoutRef<'button'> {
  /** Read aloud by screen readers, because the button shows only an icon. */
  label: string
  children: ReactNode
}

/**
 * A round, icon-only button used in the header. Sized in px so the header
 * keeps its layout when the browser text size is increased.
 */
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
      className={`relative inline-flex size-[40px] items-center justify-center rounded-full text-ink transition duration-300 ease-premium hover:bg-ink/5 ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
