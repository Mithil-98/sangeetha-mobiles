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

export function useProducts(categorySlug: string) {
  return useQuery({
    queryKey: ['products', categorySlug],
    queryFn: ({ signal }) => fetchProducts(categorySlug, signal),
  })
}

export function useProduct(slug: string) {
  return useQuery({
    queryKey: ['product', slug],
    queryFn: ({ signal }) => fetchProduct(slug, signal),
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
    staleTime: 15_000,
  })
}
