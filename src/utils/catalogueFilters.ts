// Filtering and sorting logic for product listing pages.
// Kept separate from the UI so it is easy to test and to reuse later
// when the same filters are sent to the backend API.

import type { Product, ProductVariant } from '../types/catalogue'
import { allSoldOut, fromPrice } from './stock'

export const priceRanges = [
  { id: 'under-70k', label: 'Under ₹70,000', min: 0, max: 69_999 },
  { id: '70k-1l', label: '₹70,000 – ₹1,00,000', min: 70_000, max: 100_000 },
  { id: 'over-1l', label: 'Over ₹1,00,000', min: 100_001, max: Infinity },
] as const

export type PriceRangeId = (typeof priceRanges)[number]['id']

export const sortOptions = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: low to high' },
  { id: 'price-desc', label: 'Price: high to low' },
  { id: 'discount', label: 'Biggest discount' },
  { id: 'name', label: 'Name: A to Z' },
] as const

export type SortId = (typeof sortOptions)[number]['id']

export interface CatalogueFilters {
  brands: string[]
  storage: number[]
  colours: string[]
  price: PriceRangeId | null
  /** Only variants with stock in at least one store */
  inStock: boolean
  /** Only variants in stock at one of these stores (store ids) */
  stores: number[]
  sort: SortId
}

/** A product plus the variants that match the current filters. */
export interface FilteredProduct<P extends Product = Product> {
  product: P
  matchingVariants: ProductVariant[]
  startingPrice: number
  /** Every matching option is sold out at every store */
  soldOut: boolean
}

// ---------------------------------------------------------------------------
// Reading and writing filters in the page address (?storage=128&colour=Pink)
// Keeping filters in the URL means they survive a refresh, work with the
// Back button, and can be shared as a link.
// ---------------------------------------------------------------------------

function splitList(value: string | null): string[] {
  return value ? value.split(',').filter(Boolean) : []
}

export function filtersFromSearchParams(params: URLSearchParams): CatalogueFilters {
  const price = params.get('price')
  const sort = params.get('sort')
  return {
    brands: splitList(params.get('brand')),
    storage: splitList(params.get('storage'))
      .map(Number)
      .filter((size) => Number.isInteger(size) && size > 0),
    colours: splitList(params.get('colour')),
    price: priceRanges.some((range) => range.id === price) ? (price as PriceRangeId) : null,
    inStock: params.get('stock') === 'in',
    stores: splitList(params.get('store'))
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
    sort: sortOptions.some((option) => option.id === sort) ? (sort as SortId) : 'featured',
  }
}

export function filtersToSearchParams(filters: CatalogueFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.brands.length) params.set('brand', filters.brands.join(','))
  if (filters.storage.length) params.set('storage', filters.storage.join(','))
  if (filters.colours.length) params.set('colour', filters.colours.join(','))
  if (filters.price) params.set('price', filters.price)
  if (filters.inStock) params.set('stock', 'in')
  if (filters.stores.length) params.set('store', filters.stores.join(','))
  if (filters.sort !== 'featured') params.set('sort', filters.sort)
  return params
}

export function countActiveFilters(filters: CatalogueFilters): number {
  return (
    filters.brands.length +
    filters.storage.length +
    filters.colours.length +
    (filters.price ? 1 : 0) +
    (filters.inStock ? 1 : 0) +
    filters.stores.length
  )
}

/** The same filters with every selection removed (sorting is kept). */
export function clearedFilters(filters: CatalogueFilters): CatalogueFilters {
  return { brands: [], storage: [], colours: [], price: null, inStock: false, stores: [], sort: filters.sort }
}

// ---------------------------------------------------------------------------
// Filtering and sorting
// ---------------------------------------------------------------------------

function variantMatches(variant: ProductVariant, filters: CatalogueFilters): boolean {
  if (filters.inStock && !(variant.available > 0)) return false
  if (filters.stores.length && !variant.inStockAt.some((id) => filters.stores.includes(id))) return false
  if (filters.storage.length && !filters.storage.includes(variant.storageGb ?? -1)) {
    return false
  }
  // Colour names are compared without case: ?colour=pink finds "Pink".
  if (filters.colours.length && !filters.colours.some((c) => c.toLowerCase() === (variant.colorName ?? '').toLowerCase())) {
    return false
  }
  if (filters.price) {
    const range = priceRanges.find((r) => r.id === filters.price)
    if (range && (variant.price < range.min || variant.price > range.max)) return false
  }
  return true
}

/**
 * Keeps products that have at least one variant matching every selected
 * filter, then sorts them. The "From" price uses only matching variants.
 */
export function applyFilters<P extends Product>(
  products: P[],
  filters: CatalogueFilters,
): FilteredProduct<P>[] {
  const results = products
    // Brand belongs to the whole product, so it is checked before variants.
    .filter((product) => !filters.brands.length || filters.brands.includes(product.brand))
    .map((product) => {
      const matchingVariants = product.variants.filter((v) => variantMatches(v, filters))
      return {
        product,
        matchingVariants,
        // Cheapest option you can actually buy (all options if none can be).
        startingPrice: matchingVariants.length ? fromPrice(matchingVariants) : Infinity,
        soldOut: allSoldOut(matchingVariants),
      }
    })
    .filter((result) => result.matchingVariants.length > 0)

  switch (filters.sort) {
    case 'price-asc':
      results.sort((a, b) => a.startingPrice - b.startingPrice)
      break
    case 'price-desc':
      results.sort((a, b) => b.startingPrice - a.startingPrice)
      break
    case 'discount':
      results.sort((a, b) => bestDiscount(b.matchingVariants) - bestDiscount(a.matchingVariants))
      break
    case 'name':
      results.sort((a, b) => a.product.name.localeCompare(b.product.name))
      break
    default:
      break // "featured" keeps the catalogue's own order
  }
  // Phones you can't buy anywhere go last (sort is stable, so the order holds).
  return results.sort((a, b) => Number(a.soldOut) - Number(b.soldOut))
}

/** Largest saving off MRP among some variants, as a fraction (0.25 = 25% off). */
function bestDiscount(variants: { mrp: number; price: number }[]): number {
  return Math.max(0, ...variants.map((v) => (v.mrp > 0 ? (v.mrp - v.price) / v.mrp : 0)))
}

// ---------------------------------------------------------------------------
// Options to show in the filter panel, built from the products themselves
// ---------------------------------------------------------------------------

export function getBrandFilterOptions(products: Product[]): string[] {
  return [...new Set(products.map((product) => product.brand))].sort((a, b) =>
    a.localeCompare(b),
  )
}

export function getStorageFilterOptions(products: Product[]): number[] {
  const sizes = new Set<number>()
  for (const product of products) {
    for (const variant of product.variants) {
      if (variant.storageGb !== null) sizes.add(variant.storageGb)
    }
  }
  return [...sizes].sort((a, b) => a - b)
}

export function getColourFilterOptions(products: Product[]): { name: string; hex: string }[] {
  const colours = new Map<string, { name: string; hex: string }>()
  for (const product of products) {
    for (const variant of product.variants) {
      // One option per colour, whatever the letter case ("Pink" and "pink")
      const key = variant.colorName?.toLowerCase()
      if (key && variant.colorHex && !colours.has(key)) {
        colours.set(key, { name: variant.colorName as string, hex: variant.colorHex })
      }
    }
  }
  return [...colours.values()]
}

export function formatStorage(sizeGb: number): string {
  return sizeGb >= 1024 ? `${sizeGb / 1024} TB` : `${sizeGb} GB`
}

// ---------------------------------------------------------------------------
// Stores
// ---------------------------------------------------------------------------

/**
 * A short name for each store: its city, or "City · Area" when a city has
 * more than one store ("Dev Test Store - Sample Nagar" -> area "Sample Nagar").
 */
export function storeLabels(stores: { id: number; name: string; city: string }[]): Map<number, string> {
  const perCity = new Map<string, number>()
  for (const store of stores) perCity.set(store.city, (perCity.get(store.city) ?? 0) + 1)
  return new Map(
    stores.map((store) => {
      const area = store.name.includes(' - ') ? store.name.split(' - ').pop()?.trim() : undefined
      const label = (perCity.get(store.city) ?? 0) > 1 && area ? `${store.city} · ${area}` : store.city
      return [store.id, label]
    }),
  )
}

/** The stores (as labels, in store order) holding any of these variants. */
export function storesWithStock(variants: ProductVariant[], labels: Map<number, string>): string[] {
  const ids = new Set(variants.flatMap((variant) => variant.inStockAt))
  return [...labels].filter(([id]) => ids.has(id)).map(([, label]) => label)
}
