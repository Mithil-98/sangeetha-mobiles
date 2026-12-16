import type { Product } from '../types/catalogue'
import { formatStorage } from './catalogueFilters'

/** Lowest selling price across a product's variants ("From ₹59,900"). */
export function getStartingPrice(product: Product): number {
  return Math.min(...product.variants.map((variant) => variant.price))
}

/** Unique colours of a product, in the order they first appear. */
export function getColours(product: Product): { name: string; hex: string }[] {
  const colours = new Map<string, string>()
  for (const variant of product.variants) {
    if (variant.colorName && variant.colorHex && !colours.has(variant.colorName)) {
      colours.set(variant.colorName, variant.colorHex)
    }
  }
  return [...colours].map(([name, hex]) => ({ name, hex }))
}

/** Unique storage sizes in GB, smallest first. */
export function getStorageOptionsGb(product: Product): number[] {
  const sizes = new Set(
    product.variants
      .map((variant) => variant.storageGb)
      .filter((size): size is number => size !== null),
  )
  return [...sizes].sort((a, b) => a - b)
}

/** Unique storage sizes, smallest first, formatted for display ("128 GB"). */
export function getStorageOptions(product: Product): string[] {
  return getStorageOptionsGb(product).map(formatStorage)
}
