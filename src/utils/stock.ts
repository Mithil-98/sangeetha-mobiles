import type { Product, ProductVariant } from '../types/catalogue'

export type StockStatus = 'in-stock' | 'low' | 'out'

/** How many units count as "only a few left". */
const LOW_STOCK_THRESHOLD = 3

export function getStockStatus(available: number): StockStatus {
  if (available <= 0) return 'out'
  if (available <= LOW_STOCK_THRESHOLD) return 'low'
  return 'in-stock'
}

export function describeStock(available: number): string {
  const status = getStockStatus(available)
  if (status === 'out') return 'Out of stock'
  if (status === 'low') return `Only ${available} left`
  return 'In stock'
}

// ---------------------------------------------------------------------------
// Stock across a product's options (colour × storage)
// ---------------------------------------------------------------------------


export const isInStock = (variant: ProductVariant) => variant.available > 0

/** Colours with no option left in stock (every storage size sold out). */
export function soldOutColours(variants: ProductVariant[]): Set<string> {
  const inStock = new Set(variants.filter(isInStock).map((variant) => variant.colorName))
  return new Set(
    variants
      .map((variant) => variant.colorName)
      .filter((name): name is string => !!name && !inStock.has(name)),
  )
}

/** Storage sizes with no colour left in stock. */
export function soldOutStorage(variants: ProductVariant[]): Set<number> {
  const inStock = new Set(variants.filter(isInStock).map((variant) => variant.storageGb))
  return new Set(
    variants
      .map((variant) => variant.storageGb)
      .filter((size): size is number => size !== null && !inStock.has(size)),
  )
}

/**
 * The "From" price: the cheapest option in stock, or the cheapest of all
 * when everything is sold out (then shown crossed out).
 */
export function fromPrice(variants: ProductVariant[]): number {
  const pool = variants.some(isInStock) ? variants.filter(isInStock) : variants
  return Math.min(...pool.map((variant) => variant.price))
}

/** True when none of these options can be bought at any store. */
export const allSoldOut = (variants: ProductVariant[]) => variants.length > 0 && !variants.some(isInStock)

/** A product with every option sold out. */
export const productSoldOut = (product: Product) => allSoldOut(product.variants)
