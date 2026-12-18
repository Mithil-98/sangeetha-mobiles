import { formatStorage } from '../../utils/catalogueFilters'

interface ColourSelectorProps {
  colours: { name: string; hex: string }[]
  selected: string
  onSelect: (colourName: string) => void
  /** Colours with no option in stock: still selectable, shown with a slash */
  soldOut?: Set<string>
  /** Radio group name: must differ when two selectors are on screen at once */
  name?: string
}

// Both selectors use real (visually hidden) radio buttons, so they work with
// the keyboard (arrow keys) and screen readers without extra code.

export function ColourSelector({ colours, selected, onSelect, soldOut = new Set(), name = 'colour' }: ColourSelectorProps) {
  return (
    <fieldset>
      <legend className="text-sm">
        <span className="font-semibold">Colour</span>
        <span className="text-ink-muted"> · {selected}</span>
        {soldOut.has(selected) && <span className="text-ink-muted"> · Sold out</span>}
      </legend>
      <div className="mt-3 flex flex-wrap gap-3">
        {colours.map((colour) => (
          <label
            key={colour.name}
            className="relative cursor-pointer"
            title={soldOut.has(colour.name) ? `${colour.name} · sold out` : colour.name}
          >
            <input
              type="radio"
              name={name}
              value={colour.name}
              checked={colour.name === selected}
              onChange={() => onSelect(colour.name)}
              className="peer sr-only"
            />
            <span className="sr-only">{soldOut.has(colour.name) ? `${colour.name}, sold out` : colour.name}</span>
            <span
              aria-hidden="true"
              className="block size-10 rounded-full ring-1 ring-black/15 ring-offset-2 ring-offset-canvas transition duration-300 ease-premium peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink"
              style={{ backgroundColor: colour.hex }}
            />
            {soldOut.has(colour.name) && (
              // A slash through the swatch: nothing in this colour can be bought right now
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
                <span className="absolute top-1/2 left-1/2 h-0.5 w-[130%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink/80 ring-1 ring-white/80" />
              </span>
            )}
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
  /** Sizes sold out in the selected colour: still selectable, crossed out */
  soldOut?: number[]
  /** Radio group name: must differ when two selectors are on screen at once */
  name?: string
}

export function StorageSelector({
  options,
  available,
  selected,
  onSelect,
  soldOut = [],
  name = 'storage',
}: StorageSelectorProps) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Storage</legend>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {options.map((size) => {
          const isAvailable = available.includes(size)
          const isSoldOut = isAvailable && soldOut.includes(size)
          return (
            <label key={size} className={isAvailable ? 'cursor-pointer' : 'cursor-not-allowed'}>
              <input
                type="radio"
                name={name}
                value={size}
                checked={size === selected}
                disabled={!isAvailable}
                onChange={() => onSelect(size)}
                className="peer sr-only"
              />
              <span className="flex flex-col items-center rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-medium transition duration-300 ease-premium peer-checked:border-ink peer-checked:ring-1 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:text-ink-subtle peer-disabled:line-through hover:border-ink-subtle">
                <span className={isSoldOut ? 'text-ink-subtle line-through' : ''}>{formatStorage(size)}</span>
                {isSoldOut && <span className="mt-0.5 text-xs font-normal text-ink-muted">Sold out</span>}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

interface OptionSelectorProps<T extends string | number> {
  legend: string
  options: T[]
  /** Options that exist for what is already chosen; others are shown disabled. */
  available: T[]
  selected: T
  onSelect: (value: T) => void
  format: (value: T) => string
  soldOut?: T[]
  name: string
}

/** RAM or accessory option ("Fits iPhone 16"), styled like the storage buttons. */
export function OptionSelector<T extends string | number>({
  legend,
  options,
  available,
  selected,
  onSelect,
  format,
  soldOut = [],
  name,
}: OptionSelectorProps<T>) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{legend}</legend>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {options.map((value) => {
          const isAvailable = available.includes(value)
          const isSoldOut = isAvailable && soldOut.includes(value)
          return (
            <label key={String(value)} className={isAvailable ? 'cursor-pointer' : 'cursor-not-allowed'}>
              <input
                type="radio"
                name={name}
                value={String(value)}
                checked={value === selected}
                disabled={!isAvailable}
                onChange={() => onSelect(value)}
                className="peer sr-only"
              />
              <span className="flex min-h-12 flex-col items-center justify-center rounded-2xl border border-line bg-surface px-3 py-3 text-center text-sm font-medium transition duration-300 ease-premium peer-checked:border-ink peer-checked:ring-1 peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink peer-disabled:text-ink-subtle peer-disabled:line-through hover:border-ink-subtle">
                <span className={isSoldOut ? 'text-ink-subtle line-through' : ''}>{format(value)}</span>
                {isSoldOut && <span className="mt-0.5 text-xs font-normal text-ink-muted">Sold out</span>}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
