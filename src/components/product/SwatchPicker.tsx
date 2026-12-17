import type { ProductVariant } from '../../types/catalogue'
import { formatStorage } from '../../utils/catalogueFilters'
import { colourKey, type StorageOption, type Swatch } from '../../utils/searchCard'

interface SwatchPickerProps {
  /** The phone's full name, for the screen-reader labels */
  name: string
  swatches: Swatch[]
  chosen: ProductVariant
  alternative?: ProductVariant
  onColour: (key: string) => void
  onVariant: (variant: ProductVariant) => void
  /** Storage chips for the chosen colour (sold-out sizes crossed out); left out when not wanted */
  storageOptions?: StorageOption[]
  onStorage?: (size: number) => void
}

const optionLabel = (variant: ProductVariant) =>
  [variant.colorName, variant.storageGb ? formatStorage(variant.storageGb) : null].filter(Boolean).join(' ')

/**
 * Live colour swatches (and storage chips) for a product card. Sold-out
 * options stay choosable and are marked as sold out; when the chosen one
 * is sold out, the closest option in stock is offered with one tap.
 */
export function SwatchPicker({
  name,
  swatches,
  chosen,
  alternative,
  onColour,
  onVariant,
  storageOptions = [],
  onStorage,
}: SwatchPickerProps) {
  return (
    <>
      {swatches.length > 0 && (
        <div role="radiogroup" aria-label={`Colours of ${name}`} className="mt-4 flex flex-wrap gap-2">
          {swatches.map((swatch) => {
            const selected = colourKey(chosen.colorName) === swatch.key
            const suggested = alternative && colourKey(alternative.colorName) === swatch.key && !selected
            return (
              <button
                key={swatch.key}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${swatch.name}${swatch.inStock ? '' : ', sold out'}${suggested ? ', in stock' : ''}`}
                title={swatch.inStock ? swatch.name : `${swatch.name} · sold out`}
                onClick={() => onColour(swatch.key)}
                className={`relative size-7 rounded-full ring-1 ring-black/15 transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  selected ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                } ${suggested ? 'ring-2 ring-[#208356] ring-offset-2 ring-offset-surface' : ''} ${swatch.inStock ? '' : 'opacity-60'}`}
                style={{ backgroundColor: swatch.hex }}
              >
                {!swatch.inStock && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 left-1/2 h-[1.5px] w-[120%] -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-ink"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}

      {onStorage && storageOptions.length > 0 && (
        <div role="radiogroup" aria-label={`Storage of ${name} in ${chosen.colorName ?? 'this colour'}`} className="mt-3 flex flex-wrap gap-1.5">
          {storageOptions.map((option) => {
            const selected = option.size === chosen.storageGb
            return (
              <button
                key={option.size}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${formatStorage(option.size)}${option.inStock ? '' : ', sold out'}`}
                onClick={() => onStorage(option.size)}
                className={`rounded-full border px-3 py-1 text-xs transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  selected ? 'border-ink bg-ink text-canvas' : 'border-line text-ink-muted hover:border-ink hover:text-ink'
                }`}
              >
                {option.inStock ? formatStorage(option.size) : <s>{formatStorage(option.size)}</s>}
              </button>
            )
          })}
        </div>
      )}

      {alternative && (
        <p className="mt-3 text-sm text-ink-muted" aria-live="polite">
          Sold out in {optionLabel(chosen)}.{' '}
          <button
            type="button"
            onClick={() => onVariant(alternative)}
            className="font-medium text-[#208356] underline underline-offset-4"
          >
            {optionLabel(alternative)} is in stock
          </button>
        </p>
      )}
    </>
  )
}
