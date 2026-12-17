import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { StoreQuery } from '../services/storeService'
import { fetchLocatorStores, fetchStoreDetail } from '../services/storeService'

// Live stock: re-checked after 15 seconds, like product pages
const STOCK_STALE_MS = 15_000

/** Stores for the locator. Keeps the last list on screen while the next one loads. */
export function useLocatorStores(query: StoreQuery) {
  return useQuery({
    queryKey: ['locator-stores', query],
    queryFn: ({ signal }) => fetchLocatorStores(query, signal),
    staleTime: STOCK_STALE_MS,
    placeholderData: keepPreviousData,
  })
}

export function useStoreDetail(key: string | null, query: StoreQuery) {
  return useQuery({
    queryKey: ['store-detail', key, query.sku ?? null, query.lat ?? null, query.lng ?? null],
    queryFn: ({ signal }) => fetchStoreDetail(key!, query, signal),
    enabled: key !== null,
    staleTime: STOCK_STALE_MS,
  })
}
