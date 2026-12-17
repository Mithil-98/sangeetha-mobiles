import type { ReactNode } from 'react'

interface FilterChipProps {
  selected: boolean
  onClick: () => void
  children: ReactNode
  /** How many phones this option would show, with the other filters kept */
  count?: number
  /** What is being counted, for screen readers: [one, many] */
  unit?: [string, string]
}

/** A toggle button for one filter option. aria-pressed tells screen readers its state.
 *  An option that would show no phones is dimmed and can't be chosen (unless already on). */
export function FilterChip({ selected, onClick, children, count, unit = ['phone', 'phones'] }: FilterChipProps) {
  const empty = count === 0 && !selected
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-disabled={empty || undefined}
      onClick={empty ? undefined : onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition duration-300 ease-premium ${
        selected
          ? 'border-ink bg-ink text-canvas'
          : empty
            ? 'cursor-not-allowed border-line bg-surface text-ink-subtle opacity-55'
            : 'border-line bg-surface text-ink hover:border-ink'
      }`}
    >
      {children}
      {count !== undefined && (
        <span className={selected ? 'text-canvas/70' : 'text-ink-subtle'}>
          ({count}
          <span className="sr-only"> {count === 1 ? unit[0] : unit[1]}</span>)
        </span>
      )}
    </button>
  )
}
