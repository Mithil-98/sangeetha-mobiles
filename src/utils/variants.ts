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
