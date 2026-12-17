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

export interface SearchSuggestions {
  query: string
  /** Set when nothing matched as typed and these results are for a spelling
   *  correction instead, e.g. "Samsung" for "samsng". */
  correctedQuery?: string | null
  products: ProductSuggestion[]
  brands: BrandSuggestion[]
  categories: CategorySuggestion[]
}

/** The full results page: every matching product, best match first. */
export interface SearchResults {
  query: string
  correctedQuery?: string | null
  products: Product[]
}
