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
    <label className="relative inline-flex items-center gap-2 text-sm">
      <span className="text-ink-muted">Sort by</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as SortId)}
        className="cursor-pointer appearance-none rounded-full border border-line bg-surface py-2 pr-9 pl-4 font-medium transition duration-300 ease-premium hover:border-ink"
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
