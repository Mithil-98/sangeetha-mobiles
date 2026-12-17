// Data hooks built on TanStack Query. Each one fetches from the API and gives
// the page { data, isPending, isError, error, refetch }. TanStack Query also
// caches results, so returning to a page shows data instantly instead of
// loading again.

import { useQuery } from '@tanstack/react-query'
import {
  fetchProduct,
  fetchProducts,
  fetchStores,
  fetchVariantStock,
} from '../services/catalogueService'

// Products carry live stock, so they are re-checked after 15 seconds (and
// whenever the customer comes back to the tab after that).
const STOCK_STALE_MS = 15_000

export function useProducts(categorySlug: string) {
  return useQuery({
    queryKey: ['products', categorySlug],
    queryFn: ({ signal }) => fetchProducts(categorySlug, signal),
    staleTime: STOCK_STALE_MS,
  })
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ['product', slug],
    queryFn: ({ signal }) => fetchProduct(slug, signal),
    staleTime: STOCK_STALE_MS,
  })
}

export function useStores() {
  return useQuery({
    queryKey: ['stores'],
    queryFn: ({ signal }) => fetchStores(signal),
  })
}

/** Stock changes more often than product details, so it is refreshed sooner. */
export function useVariantStock(variantId: number | undefined) {
  return useQuery({
    queryKey: ['variant-stock', variantId],
    queryFn: ({ signal }) => fetchVariantStock(variantId!, signal),
    enabled: variantId !== undefined,
    staleTime: STOCK_STALE_MS,
  })
}
