import type { ReactNode } from 'react'

interface SectionHeadingProps {
  eyebrow: string
  title: string
  description?: string
  /** Optional link or button shown on the right on wide screens. */
  action?: ReactNode
}

/** Consistent heading block used at the top of homepage sections. */
export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: SectionHeadingProps) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p className="text-xs font-medium tracking-[0.3em] text-ink-subtle uppercase">
          {eyebrow}
        </p>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">
          {title}
        </h2>
        {description && (
          <p className="mt-4 text-lg text-ink-muted">{description}</p>
        )}
      </div>
      {action}
    </div>
  )
}
