import { formatStorage } from '../../utils/catalogueFilters'

interface ColourSelectorProps {
  colours: { name: string; hex: string }[]
  selected: string
  onSelect: (colourName: string) => void
}

// Both selectors use real (visually hidden) radio buttons, so they work with
// the keyboard (arrow keys) and screen readers without extra code.

export function ColourSelector({ colours, selected, onSelect }: ColourSelectorProps) {
  return (
    <fieldset>
      <legend className="text-sm">
        <span className="font-semibold">Colour</span>
        <span className="text-ink-muted"> · {selected}</span>
      </legend>
      <div className="mt-3 flex flex-wrap gap-3">
        {colours.map((colour) => (
          <label key={colour.name} className="cursor-pointer" title={colour.name}>
            <input
              type="radio"
              name="colour"
              value={colour.name}
              checked={colour.name === selected}
              onChange={() => onSelect(colour.name)}
              className="peer sr-only"
            />
            <span className="sr-only">{colour.name}</span>
            <span
              aria-hidden="true"
              className="block size-10 rounded-full ring-1 ring-black/15 ring-offset-2 ring-offset-canvas transition duration-300 ease-premium peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink"
              style={{ backgroundColor: colour.hex }}
            />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

interface StorageSelectorProps {
  options: number[]
  /** Sizes that exist in the selected colour; others are shown disabled. */
  available: number[]
  selected: number
  onSelect: (sizeGb: number) => void
}

export function StorageSelector({ options, available, selected, onSelect }: StorageSelectorProps) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Storage</legend>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {options.map((size) => {
          const isAvailable = available.includes(size)
          return (
            <label key={size} className={isAvailable ? 'cursor-pointer' : 'cursor-not-allowed'}>
              <input
                type="radio"
                name="storage"
                value={size}
                checked={size === selected}
                disabled={!isAvailable}
                onChange={() => onSelect(size)}
                className="peer sr-only"
              />
              <span className="flex flex-col items-center rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-medium transition duration-300 ease-premium peer-checked:border-ink peer-checked:ring-1 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:text-ink-subtle peer-disabled:line-through hover:border-ink-subtle">
                {formatStorage(size)}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
