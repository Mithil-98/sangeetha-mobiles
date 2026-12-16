// The one place the frontend gets catalogue data from.
// Today it reads the development mock data. In Phase 3 these functions will
// call the FastAPI backend instead, and the pages using them won't need to
// change much, because they never touch the mock data directly.

import { mockInventory, mockProducts, mockStores } from '../data/mockCatalogue'
import type { MockProduct } from '../data/mockCatalogue'
import type { InventoryLevel, Store } from '../types/catalogue'

export function getProductsByCategory(categorySlug: string): MockProduct[] {
  return mockProducts.filter((product) => product.categorySlug === categorySlug)
}

export function getProductBySlug(slug: string): MockProduct | undefined {
  return mockProducts.find((product) => product.slug === slug)
}

export interface StoreStock {
  store: Store
  stock: InventoryLevel | undefined
}

/** Stock of one variant in every store. */
export function getStockForVariant(variantId: number): StoreStock[] {
  return mockStores.map((store) => ({
    store,
    stock: mockInventory.find(
      (level) => level.variantId === variantId && level.storeId === store.id,
    ),
  }))
}
