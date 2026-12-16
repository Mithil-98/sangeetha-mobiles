import type { ReactNode } from 'react'

interface FilterChipProps {
  selected: boolean
  onClick: () => void
  children: ReactNode
}

/** A toggle button for one filter option. aria-pressed tells screen readers its state. */
export function FilterChip({ selected, onClick, children }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition duration-300 ease-premium ${
        selected
          ? 'border-ink bg-ink text-canvas'
          : 'border-line bg-surface text-ink hover:border-ink'
      }`}
    >
      {children}
    </button>
  )
}
