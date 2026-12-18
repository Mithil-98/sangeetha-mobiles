// TypeScript shapes for catalogue data. They mirror the PostgreSQL tables in
// database/migrations/001_create_catalogue_schema.sql, using camelCase names
// (storage_gb -> storageGb), which is the JavaScript convention.

export interface ProductVariant {
  id: number
  sku: string
  storageGb: number | null
  /** RAM in GB; null when not published (iPhones) or not applicable */
  ramGb?: number | null
  /** Accessory option, e.g. the phone a case fits or a cable length */
  optionLabel?: string | null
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
  /** e.g. "accessories" for a charger (category "chargers") */
  parentCategorySlug?: string | null
  variants: ProductVariant[]
  /** Manufacturer specs. Values that could not be verified are absent. */
  specs?: ProductSpecs | null
  specSources?: { url: string; usedFor: string | null }[] | null
  /** India launch date, YYYY-MM-DD */
  launchedInIndiaOn?: string | null
  /** Sample "New" flag (development data) */
  isNewArrival?: boolean
  /** Accessories: the phones it is made for */
  compatibleWith?: ProductLink[]
  /** Product page of a phone: accessories made for it */
  accessories?: ProductLink[]
}

export interface ProductLink {
  slug: string
  brand: string
  name: string
  categorySlug: string
}

/** Phone specs (accessories use their own flat keys, see AccessorySpecs). */
export interface ProductSpecs {
  chipset?: string | null
  display?: {
    sizeIn?: number | null
    type?: string | null
    resolution?: string | null
    refreshHz?: number | null
    peakBrightnessNits?: number | null
  } | null
  rearCamera?: string | null
  frontCamera?: string | null
  batteryMah?: number | null
  batteryNote?: string | null
  wiredChargingW?: number | null
  wirelessChargingW?: number | null
  os?: string | null
  ipRating?: string | null
  weightG?: number | null
  [key: string]: unknown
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
