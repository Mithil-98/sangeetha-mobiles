// The one place the frontend gets catalogue data from: the FastAPI backend.
// Pages use these through the hooks in src/hooks/useCatalogue.ts.

import type { Product, Store, StoreStock } from '../types/catalogue'
import { apiGet } from './apiClient'

export function fetchProducts(categorySlug: string, signal?: AbortSignal): Promise<Product[]> {
  const params = new URLSearchParams({ category: categorySlug })
  return apiGet<Product[]>(`/api/products?${params}`, signal)
}

export function fetchProduct(slug: string, signal?: AbortSignal): Promise<Product> {
  return apiGet<Product>(`/api/products/${encodeURIComponent(slug)}`, signal)
}

export function fetchStores(signal?: AbortSignal): Promise<Store[]> {
  return apiGet<Store[]>('/api/stores', signal)
}

export function fetchVariantStock(variantId: number, signal?: AbortSignal): Promise<StoreStock[]> {
  return apiGet<StoreStock[]>(`/api/variants/${variantId}/stock`, signal)
}
