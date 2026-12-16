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

/** Stock of one variant in one store (the inventory table). */
export interface InventoryLevel {
  variantId: number
  storeId: number
  quantityOnHand: number
  quantityReserved: number
  quantityAvailable: number
}

export interface Store {
  id: number
  storeCode: string
  name: string
  city: string
  state: string
}
