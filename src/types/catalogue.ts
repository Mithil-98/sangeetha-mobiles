// TypeScript shapes for catalogue data. They mirror the PostgreSQL tables in
// database/migrations/001_create_catalogue_schema.sql, using camelCase names
// (storage_gb -> storageGb), which is the JavaScript convention.

export interface ProductVariant {
  id: number
  sku: string
  storageGb: number | null
  colorName: string | null
  colorHex: string | null
  /** Maximum retail price, in rupees */
  mrp: number
  /** Selling price, in rupees */
  price: number
  currencyCode: string
  /** Units in stock across all active stores */
  available: number
  /** Ids of the active stores with at least one unit */
  inStockAt: number[]
}

export interface Product {
  id: number
  slug: string
  brand: string
  name: string
  shortDescription: string | null
  categorySlug: string
  variants: ProductVariant[]
}

export interface Store {
  id: number
  storeCode: string
  name: string
  city: string
  state: string
}

/** How many units of a variant one store can sell right now. */
export interface StoreStock {
  store: Store
  quantityAvailable: number
}
