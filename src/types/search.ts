// Shapes for search. They mirror backend/app/schemas.py.

import type { Product } from './catalogue'

export interface ProductSuggestion {
  slug: string
  brand: string
  name: string
  categorySlug: string
  /** Lowest price of the variants on sale, and that variant's MRP. */
  fromPrice: number
  fromMrp: number
  /** Colour hex codes (at most 5) and how many colours there are in all. */
  colours: string[]
  colourCount: number
  storageOptions: number[]
  /** Cities of the stores that have at least one of these in stock. */
  storeCities: string[]
}

export interface BrandSuggestion {
  name: string
  productCount: number
}

export interface CategorySuggestion {
  slug: string
  name: string
  productCount: number
}

/** One part of a smart search the store understood, shown as a chip:
 *  "Samsung", "Under ₹1,30,000", "256 GB", "Black", "In stock"... */
export interface UnderstoodPart {
  kind: 'brand' | 'price' | 'storage' | 'colour' | 'stock' | 'store' | 'sort'
  label: string
  /** The search with this part taken out, to undo it. */
  without: string
}

/** When a search found nothing: drop this part to find `count` phones. */
export interface Relaxation {
  label: string
  query: string
  count: number
}

/** Only when nothing matched: ways to widen the search, and the closest
 *  phones (from real stock) with a plain reason for showing them. */
interface NoResultsHelp<P> {
  relaxations?: Relaxation[]
  recommendedReason?: string | null
  recommended?: P[]
}

interface SmartSearchFields {
  understood?: UnderstoodPart[]
  /** What search can't do yet, e.g. "Camera ranking isn't available yet." */
  note?: string | null
}

export interface SearchSuggestions extends SmartSearchFields, NoResultsHelp<ProductSuggestion> {
  query: string
  /** Set when nothing matched as typed and these results are for a spelling
   *  correction instead, e.g. "Samsung" for "samsng". */
  correctedQuery?: string | null
  products: ProductSuggestion[]
  brands: BrandSuggestion[]
  categories: CategorySuggestion[]
}

/** The full results page: every matching product, best match first. */
export interface SearchResults extends SmartSearchFields, NoResultsHelp<Product> {
  query: string
  correctedQuery?: string | null
  /** When a price limit left nothing: the lowest price that matches the rest. */
  priceHint?: number | null
  products: Product[]
}
