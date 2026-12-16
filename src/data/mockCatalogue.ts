// DEVELOPMENT DATA ONLY.
// A copy of the fictional sample data in
// database/seeds/001_dev_catalogue_seed.sql, so the frontend can be built
// before the backend API exists. It will be replaced by API calls in Phase 3.
// Prices, stock and stores are NOT real Sangeetha Mobiles data.

import type { InventoryLevel, Product, Store } from '../types/catalogue'

/** Placeholder artwork settings, only needed until real product images exist. */
export type MockProduct = Product & {
  lensCount: 2 | 3
  /** Colour shown on the product card illustration */
  featuredColour: string
}

export const mockProducts: MockProduct[] = [
  {
    id: 1,
    slug: 'apple-iphone-16',
    brand: 'Apple',
    name: 'iPhone 16',
    shortDescription: 'Sample listing: iPhone 16.',
    categorySlug: 'smartphones',
    lensCount: 2,
    featuredColour: 'Pink',
    variants: [
      { id: 1, sku: 'DEV-IP16-128-BLK', storageGb: 128, colorName: 'Black', colorHex: '#1C1C1E', mrp: 79900, price: 74900, currencyCode: 'INR' },
      { id: 2, sku: 'DEV-IP16-128-WHT', storageGb: 128, colorName: 'White', colorHex: '#F5F5F0', mrp: 79900, price: 74900, currencyCode: 'INR' },
      { id: 3, sku: 'DEV-IP16-128-PNK', storageGb: 128, colorName: 'Pink', colorHex: '#F2C6D2', mrp: 79900, price: 74900, currencyCode: 'INR' },
      { id: 4, sku: 'DEV-IP16-256-BLK', storageGb: 256, colorName: 'Black', colorHex: '#1C1C1E', mrp: 89900, price: 84900, currencyCode: 'INR' },
      { id: 5, sku: 'DEV-IP16-256-WHT', storageGb: 256, colorName: 'White', colorHex: '#F5F5F0', mrp: 89900, price: 84900, currencyCode: 'INR' },
      { id: 6, sku: 'DEV-IP16-256-PNK', storageGb: 256, colorName: 'Pink', colorHex: '#F2C6D2', mrp: 89900, price: 84900, currencyCode: 'INR' },
    ],
  },
  {
    id: 2,
    slug: 'apple-iphone-16-pro',
    brand: 'Apple',
    name: 'iPhone 16 Pro',
    shortDescription: 'Sample listing: iPhone 16 Pro.',
    categorySlug: 'smartphones',
    lensCount: 3,
    featuredColour: 'Desert Titanium',
    variants: [
      { id: 7, sku: 'DEV-IP16P-128-BTI', storageGb: 128, colorName: 'Black Titanium', colorHex: '#3C3C3D', mrp: 119900, price: 112900, currencyCode: 'INR' },
      { id: 8, sku: 'DEV-IP16P-128-DTI', storageGb: 128, colorName: 'Desert Titanium', colorHex: '#BFA48F', mrp: 119900, price: 112900, currencyCode: 'INR' },
      { id: 9, sku: 'DEV-IP16P-256-BTI', storageGb: 256, colorName: 'Black Titanium', colorHex: '#3C3C3D', mrp: 129900, price: 122900, currencyCode: 'INR' },
      { id: 10, sku: 'DEV-IP16P-256-DTI', storageGb: 256, colorName: 'Desert Titanium', colorHex: '#BFA48F', mrp: 129900, price: 122900, currencyCode: 'INR' },
    ],
  },
  {
    id: 3,
    slug: 'apple-iphone-15',
    brand: 'Apple',
    name: 'iPhone 15',
    shortDescription: 'Sample listing: iPhone 15.',
    categorySlug: 'smartphones',
    lensCount: 2,
    featuredColour: 'Blue',
    variants: [
      { id: 11, sku: 'DEV-IP15-128-BLK', storageGb: 128, colorName: 'Black', colorHex: '#2E2E30', mrp: 69900, price: 59900, currencyCode: 'INR' },
      { id: 12, sku: 'DEV-IP15-128-BLU', storageGb: 128, colorName: 'Blue', colorHex: '#D5DDDF', mrp: 69900, price: 59900, currencyCode: 'INR' },
    ],
  },
]

export const mockStores: Store[] = [
  { id: 1, storeCode: 'DEV-HYD-001', name: 'Dev Test Store - Sample Nagar', city: 'Hyderabad', state: 'Telangana' },
  { id: 2, storeCode: 'DEV-BLR-001', name: 'Dev Test Store - Demo Layout', city: 'Bengaluru', state: 'Karnataka' },
  { id: 3, storeCode: 'DEV-CHN-001', name: 'Dev Test Store - Mock Street', city: 'Chennai', state: 'Tamil Nadu' },
]

/**
 * Stock for every variant in every store, using the seed script's formula:
 *   on hand  = (variant id x 7 + store id x 3) mod 15
 *   reserved = 1 when on hand is 5 or more, otherwise 0
 * Note: PostgreSQL may number the variants in a different order than they
 * are listed here, so these numbers can differ from the real database.
 * Temporary: replaced by real stock from the API in Phase 3.
 */
export const mockInventory: InventoryLevel[] = mockProducts.flatMap((product) =>
  product.variants.flatMap((variant) =>
    mockStores.map((store) => {
      const quantityOnHand = (variant.id * 7 + store.id * 3) % 15
      const quantityReserved = quantityOnHand >= 5 ? 1 : 0
      return {
        variantId: variant.id,
        storeId: store.id,
        quantityOnHand,
        quantityReserved,
        quantityAvailable: quantityOnHand - quantityReserved,
      }
    }),
  ),
)
