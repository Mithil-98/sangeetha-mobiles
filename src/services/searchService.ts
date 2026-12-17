import type { PopularSearch, SearchResults, SearchSuggestions } from '../types/search'
import { apiGet } from './apiClient'

export function fetchSuggestions(query: string, signal?: AbortSignal): Promise<SearchSuggestions> {
  return apiGet<SearchSuggestions>(`/api/search/suggestions?q=${encodeURIComponent(query)}`, signal)
}

/** Everything the results page sends: the words, Strict/Smart, and the page's filters. */
export interface SearchRequest {
  q: string
  mode?: 'smart' | 'strict'
  brand?: string
  storage?: string
  colour?: string
  price?: string
  stock?: string
  store?: string
  xray?: boolean
  /** Log this search (anonymously) for the popular searches and insights */
  log?: boolean
  source?: 'results_page' | 'spotlight'
}

export function searchRequestParams(request: SearchRequest): URLSearchParams {
  const params = new URLSearchParams({ q: request.q })
  if (request.mode === 'strict') params.set('mode', 'strict')
  for (const key of ['brand', 'storage', 'colour', 'price', 'stock', 'store'] as const) {
    const value = request[key]
    if (value) params.set(key, value)
  }
  if (request.xray) params.set('xray', 'true')
  if (request.log) params.set('log', 'true')
  if (request.source && request.source !== 'results_page') params.set('source', request.source)
  return params
}

export function fetchSearchResults(request: SearchRequest, signal?: AbortSignal): Promise<SearchResults> {
  return apiGet<SearchResults>(`/api/search?${searchRequestParams(request)}`, signal)
}

export function fetchPopularSearches(signal?: AbortSignal): Promise<PopularSearch[]> {
  return apiGet<PopularSearch[]>('/api/search/popular', signal)
}

export interface SearchClick {
  searchEventId?: number | null
  query: string
  normalizedQuery?: string | null
  slug: string
  sku?: string | null
  position: number
}

/**
 * Notes (anonymously) which result was opened. Fire and forget: keepalive
 * lets it finish while the page changes, and a failure never matters.
 */
export function logSearchClick(click: SearchClick): void {
  try {
    void fetch('/api/search/click', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(click),
    }).catch(() => undefined)
  } catch {
    // Logging is best effort
  }
}

export interface SearchInsights {
  days: number
  searches: number
  zero_result_searches: number
  clicks: number
  top_searches: { query: string; count: number; avg_results: number }[]
  zero_result: { query: string; count: number; last_seen: string }[]
  typo_corrections: { query: string; corrected: string; count: number }[]
  clicked_positions: { position: number; count: number }[]
}

export function fetchSearchInsights(days: number, signal?: AbortSignal): Promise<SearchInsights> {
  return apiGet<SearchInsights>(`/api/search/insights?days=${days}`, signal)
}
