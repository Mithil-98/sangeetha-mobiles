// Pure helpers for the search result cards: colour swatches and which
// option (variant) to show. Colour names are compared without case, so
// "Pink" and "pink" are one swatch.

import type { ProductVariant } from '../types/catalogue'

export interface Swatch {
  /** Lower-case key, e.g. "black titanium" */
  key: string
  /** The name as the catalogue spells it */
  name: string
  hex: string
  inStock: boolean
}

export const colourKey = (name: string | null | undefined) => (name ?? '').trim().toLowerCase()

/** One swatch per colour (case-insensitive), in the catalogue's order. */
export function swatchesOf(variants: ProductVariant[]): Swatch[] {
  const swatches = new Map<string, Swatch>()
  for (const variant of variants) {
    const key = colourKey(variant.colorName)
    if (!key) continue
    const existing = swatches.get(key)
    if (existing) {
      existing.inStock ||= variant.available > 0
    } else {
      swatches.set(key, {
        key,
        name: variant.colorName ?? key,
        hex: variant.colorHex ?? '#8E8E95',
        inStock: variant.available > 0,
      })
    }
  }
  return [...swatches.values()]
}

/** The option to show for a colour: the cheapest in stock, else the cheapest. */
export function variantForColour(variants: ProductVariant[], key: string): ProductVariant | undefined {
  const ofColour = variants.filter((variant) => colourKey(variant.colorName) === key)
  const pool = ofColour.some((variant) => variant.available > 0)
    ? ofColour.filter((variant) => variant.available > 0)
    : ofColour
  return [...pool].sort((a, b) => a.price - b.price)[0]
}

/** The first option to show: the cheapest one in stock, else the cheapest. */
export function initialVariant(variants: ProductVariant[]): ProductVariant | undefined {
  const pool = variants.some((variant) => variant.available > 0)
    ? variants.filter((variant) => variant.available > 0)
    : variants
  return [...pool].sort((a, b) => a.price - b.price)[0]
}

/**
 * When the chosen option is sold out everywhere: the closest one that can
 * be bought. Same storage first, then the nearest price.
 */
export function closestAvailable(variants: ProductVariant[], chosen: ProductVariant): ProductVariant | undefined {
  if (chosen.available > 0) return undefined
  const inStock = variants.filter((variant) => variant.available > 0 && variant.id !== chosen.id)
  return [...inStock].sort(
    (a, b) =>
      Number(a.storageGb !== chosen.storageGb) - Number(b.storageGb !== chosen.storageGb) ||
      Math.abs(a.price - chosen.price) - Math.abs(b.price - chosen.price),
  )[0]
}

export interface StorageOption {
  size: number
  inStock: boolean
}

/** The storage sizes a colour comes in, smallest first. */
export function storageOptionsFor(variants: ProductVariant[], key: string): StorageOption[] {
  const sizes = new Map<number, boolean>()
  for (const variant of variants) {
    if (colourKey(variant.colorName) !== key || variant.storageGb === null) continue
    sizes.set(variant.storageGb, (sizes.get(variant.storageGb) ?? false) || variant.available > 0)
  }
  return [...sizes].map(([size, inStock]) => ({ size, inStock })).sort((a, b) => a.size - b.size)
}

/**
 * The option to show when a colour is chosen: the same storage as now if
 * that colour has it in stock, otherwise the colour's best option.
 */
export function variantForColourKeepingStorage(
  variants: ProductVariant[],
  key: string,
  storageGb: number | null | undefined,
): ProductVariant | undefined {
  const same = variants.find(
    (variant) => colourKey(variant.colorName) === key && variant.storageGb === storageGb && variant.available > 0,
  )
  return same ?? variantForColour(variants, key)
}
