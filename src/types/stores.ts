// Shapes for the store locator. They mirror StoreLocatorOut / StoreDetailOut
// in backend/app/schemas.py.

import type { Store } from './catalogue'

export type StockLevel = 'in' | 'low' | 'out'

/** Weekly hours, local time: {"mon": [["10:00", "21:00"]], ...}. */
export type OpeningHours = Partial<Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun', [string, string][]>>

export interface LocatorStore extends Store {
  area: string | null
  addressLine1: string | null
  addressLine2: string | null
  postalCode: string | null
  phone: string | null
  latitude: number | null
  longitude: number | null
  /** Only when a location was given (used for that request only) */
  distanceKm: number | null
  /** Only when a phone or option was chosen */
  stock: { units: number; level: StockLevel } | null
  /** Null when unknown: then "Open now" is never shown */
  hours: OpeningHours | null
  openNow: boolean | null
  /** Fictitious development store: address, phone and hours are samples */
  isSample: boolean
  hoursAreSample: boolean
  /** Only when a searched 6-digit PIN had no branch: these are the nearest stores to it */
  pinFallback?: { pin: string; region: string; precision: 'district' | 'circle' } | null
}

export interface StoreVariantStock {
  sku: string
  colorName: string | null
  colorHex: string | null
  storageGb: number | null
  price: number
  units: number
  level: StockLevel
}

export interface StoreProductStock {
  slug: string
  brand: string
  name: string
  units: number
  level: StockLevel
  variants: StoreVariantStock[]
}

export interface StoreDetail extends LocatorStore {
  products: StoreProductStock[]
}
