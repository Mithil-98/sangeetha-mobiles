import type { Product, ProductVariant } from '../types/catalogue'
import { getColours, getStorageOptionsGb } from './product'

export interface VariantSelection {
  colour: { name: string; hex: string }
  /** null for products without storage (accessories) */
  storageGb: number | null
  /** null when RAM is not published (iPhones) or not applicable */
  ramGb: number | null
  /** Accessory option, e.g. the phone a case fits or a cable length */
  optionLabel: string | null
  variant: ProductVariant
  /** Storage sizes that exist in the selected colour (and option). */
  storageForColour: number[]
  /** Every RAM size of the product, smallest first. */
  ramOptions: number[]
  /** RAM sizes that exist for the selected colour, option and storage. */
  ramForSelection: number[]
  /** Every accessory option of the product, in catalogue order. */
  optionLabels: string[]
  /** Options that exist in the selected colour. */
  optionsForColour: string[]
}

const uniqueSorted = (values: (number | null)[]) =>
  [...new Set(values.filter((v): v is number => v !== null))].sort((a, b) => a - b)

const uniqueLabels = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))]

/**
 * Works out which variant to show from the (possibly missing or invalid)
 * colour, storage, RAM and option in the page address. Falls back to the
 * product's featured colour and the first option / smallest size available
 * for what is already chosen. Works for phones (storage, RAM) and for
 * accessories (no storage; maybe an option such as "iPhone 16").
 */
export function resolveSelection(
  product: Product & { featuredColour?: string },
  colourParam: string | null,
  storageParam: string | null,
  extra: { ram?: string | null; option?: string | null } = {},
): VariantSelection | null {
  const colours = getColours(product)
  const colour =
    colours.find((c) => c.name === colourParam) ??
    colours.find((c) => c.name === product.featuredColour) ??
    colours[0]
  if (!colour) return null

  const inColour = product.variants.filter((v) => v.colorName === colour.name)

  const optionLabels = uniqueLabels(product.variants.map((v) => v.optionLabel ?? null))
  const optionsForColour = uniqueLabels(inColour.map((v) => v.optionLabel ?? null))
  const optionLabel =
    optionsForColour.length === 0
      ? null
      : (optionsForColour.find((o) => o === extra.option) ?? optionsForColour[0])
  const inOption = inColour.filter((v) => (v.optionLabel ?? null) === optionLabel)

  const storageForColour = getStorageOptionsGb(product).filter((size) =>
    inOption.some((v) => v.storageGb === size),
  )
  const requested = Number(storageParam)
  const storageGb =
    storageForColour.length === 0
      ? null
      : storageForColour.includes(requested)
        ? requested
        : storageForColour[0]
  const inStorage = inOption.filter((v) => v.storageGb === storageGb)

  const ramOptions = uniqueSorted(product.variants.map((v) => v.ramGb ?? null))
  const ramForSelection = uniqueSorted(inStorage.map((v) => v.ramGb ?? null))
  const requestedRam = Number(extra.ram)
  const ramGb =
    ramForSelection.length === 0
      ? null
      : ramForSelection.includes(requestedRam)
        ? requestedRam
        : ramForSelection[0]

  const variant = inStorage.find((v) => (v.ramGb ?? null) === ramGb) ?? inStorage[0]
  if (!variant) return null

  return {
    colour,
    storageGb,
    ramGb: variant.ramGb ?? null,
    optionLabel,
    variant,
    storageForColour,
    ramOptions,
    ramForSelection,
    optionLabels,
    optionsForColour,
  }
}

export function discountPercent(variant: ProductVariant): number {
  return Math.round(((variant.mrp - variant.price) / variant.mrp) * 100)
}

/**
 * The colour to show first: the one asked for, else the featured colour,
 * else the first colour, preferring one that is in stock somewhere.
 */
export function preferredColour(product: Product, ...wanted: (string | null | undefined)[]): string | null {
  const colours = getColours(product).map((colour) => colour.name)
  const inStock = (name: string) => product.variants.some((v) => v.colorName === name && v.available > 0)
  const candidates = [...wanted.filter((name): name is string => !!name && colours.includes(name)), ...colours]
  return candidates.find(inStock) ?? candidates[0] ?? null
}
