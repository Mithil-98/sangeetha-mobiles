import { ChevronDown } from 'lucide-react'
import type { SortId } from '../../utils/catalogueFilters'
import { sortOptions } from '../../utils/catalogueFilters'

interface SortSelectProps {
  value: SortId
  onChange: (value: SortId) => void
}

/** Sort dropdown. Uses the browser's native <select> for built-in accessibility. */
export function SortSelect({ value, onChange }: SortSelectProps) {
  return (
    <label className="relative flex min-w-0 flex-1 items-center gap-2 text-sm sm:flex-none">
      {/* Visible from tablet width up; on phones it is read only by screen readers */}
      <span className="sr-only shrink-0 text-ink-muted sm:not-sr-only">Sort by</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as SortId)}
        className="w-full min-w-0 cursor-pointer appearance-none truncate rounded-full border border-line bg-surface py-2 pr-9 pl-4 font-medium transition duration-300 ease-premium hover:border-ink"
      >
        {sortOptions.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4" aria-hidden="true" />
    </label>
  )
}
