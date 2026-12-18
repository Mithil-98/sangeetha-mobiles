import type { Product } from '../../types/catalogue'
import { getColours, getStorageOptionsGb } from '../../utils/product'
import { optionLegend } from '../../utils/specs'
import { soldOutColours } from '../../utils/stock'
import type { VariantSelection } from '../../utils/variants'
import { ColourSelector, OptionSelector, StorageSelector } from './VariantSelector'

export interface VariantChoice {
  colour?: string
  storage?: number
  ram?: number
  option?: string
}

interface VariantOptionsProps {
  product: Product
  selection: VariantSelection
  onChange: (next: VariantChoice) => void
  /** Prefix for radio group names (two selectors may be on screen at once) */
  name?: string
}

/**
 * Every choice a product offers, in order: colour, the accessory option
 * (e.g. which phone a case fits), storage, then RAM. Selectors with only
 * one possible value are not shown.
 */
export function VariantOptions({ product, selection, onChange, name }: VariantOptionsProps) {
  const group = (part: string) => (name ? `${name}-${part}` : part)
  const { colour, storageGb, ramGb, optionLabel, storageForColour, ramOptions, ramForSelection, optionLabels, optionsForColour } =
    selection
  const current: VariantChoice = {
    colour: colour.name,
    storage: storageGb ?? undefined,
    ram: ramGb ?? undefined,
    option: optionLabel ?? undefined,
  }
  const sameColour = product.variants.filter((v) => v.colorName === colour.name)
  const storageOptions = getStorageOptionsGb(product)

  return (
    <>
      <ColourSelector
        name={group('colour')}
        colours={getColours(product)}
        selected={colour.name}
        onSelect={(next) => onChange({ ...current, colour: next })}
        soldOut={soldOutColours(product.variants)}
      />

      {optionLabels.length > 1 && optionLabel && (
        <OptionSelector
          name={group('option')}
          legend={optionLegend(optionLabels)}
          options={optionLabels}
          available={optionsForColour}
          selected={optionLabel}
          format={(value) => value}
          onSelect={(value) => onChange({ ...current, option: value })}
          soldOut={optionsForColour.filter((label) =>
            sameColour.filter((v) => v.optionLabel === label).every((v) => v.available <= 0),
          )}
        />
      )}

      {storageOptions.length > 0 && storageGb !== null && (
        <StorageSelector
          name={group('storage')}
          options={storageOptions}
          available={storageForColour}
          selected={storageGb}
          onSelect={(size) => onChange({ ...current, storage: size })}
          soldOut={storageForColour.filter((size) =>
            sameColour.filter((v) => v.storageGb === size).every((v) => v.available <= 0),
          )}
        />
      )}

      {ramOptions.length > 1 && ramGb !== null && (
        <OptionSelector
          name={group('ram')}
          legend="RAM"
          options={ramOptions}
          available={ramForSelection}
          selected={ramGb}
          format={(value) => `${value} GB`}
          onSelect={(value) => onChange({ ...current, ram: value })}
          soldOut={ramForSelection.filter((ram) =>
            sameColour.some((v) => v.storageGb === storageGb && v.ramGb === ram && v.available <= 0),
          )}
        />
      )}
    </>
  )
}
