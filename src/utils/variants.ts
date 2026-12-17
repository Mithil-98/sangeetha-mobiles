import type { Product, ProductVariant } from '../types/catalogue'
import { getColours, getStorageOptionsGb } from './product'

export interface VariantSelection {
  colour: { name: string; hex: string }
  storageGb: number
  variant: ProductVariant
  /** Storage sizes that exist in the selected colour. */
  storageForColour: number[]
}

/**
 * Works out which variant to show from the (possibly missing or invalid)
 * colour and storage in the page address. Falls back to the product's
 * featured colour and the smallest storage available in that colour.
 */
export function resolveSelection(
  product: Product & { featuredColour?: string },
  colourParam: string | null,
  storageParam: string | null,
): VariantSelection | null {
  const colours = getColours(product)
  const colour =
    colours.find((c) => c.name === colourParam) ??
    colours.find((c) => c.name === product.featuredColour) ??
    colours[0]
  if (!colour) return null

  const storageForColour = getStorageOptionsGb(product).filter((size) =>
    product.variants.some((v) => v.colorName === colour.name && v.storageGb === size),
  )
  const requested = Number(storageParam)
  const storageGb = storageForColour.includes(requested) ? requested : storageForColour[0]

  const variant = product.variants.find(
    (v) => v.colorName === colour.name && v.storageGb === storageGb,
  )
  if (!variant) return null

  return { colour, storageGb, variant, storageForColour }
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
