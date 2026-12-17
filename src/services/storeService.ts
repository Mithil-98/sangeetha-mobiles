import type { LocatorStore, StoreDetail } from '../types/stores'
import { apiGet } from './apiClient'

export interface StoreQuery {
  q?: string
  sku?: string
  inStockOnly?: boolean
  /** The shopper's position: sent for this request only, never stored */
  lat?: number
  lng?: number
  sort?: 'distance' | 'name' | 'stock'
}

function toParams(query: StoreQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.q?.trim()) params.set('q', query.q.trim())
  if (query.sku) params.set('sku', query.sku)
  if (query.inStockOnly && query.sku) params.set('in_stock_only', 'true')
  if (query.lat !== undefined && query.lng !== undefined) {
    // About 100 m of precision is plenty for "how far is the store"
    params.set('lat', query.lat.toFixed(3))
    params.set('lng', query.lng.toFixed(3))
  }
  if (query.sort) params.set('sort', query.sort)
  return params
}

export function fetchLocatorStores(query: StoreQuery, signal?: AbortSignal): Promise<LocatorStore[]> {
  const params = toParams(query)
  return apiGet<LocatorStore[]>(`/api/stores${params.size ? `?${params}` : ''}`, signal)
}

export function fetchStoreDetail(key: string, query: StoreQuery, signal?: AbortSignal): Promise<StoreDetail> {
  const params = toParams({ sku: query.sku, lat: query.lat, lng: query.lng })
  return apiGet<StoreDetail>(`/api/stores/${encodeURIComponent(key)}${params.size ? `?${params}` : ''}`, signal)
}
