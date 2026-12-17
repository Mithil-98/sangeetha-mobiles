// Shapes for search. They mirror backend/app/schemas.py.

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
  products: ProductSuggestion[]
  brands: BrandSuggestion[]
  categories: CategorySuggestion[]
}
