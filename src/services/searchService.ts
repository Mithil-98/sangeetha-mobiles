import type { SearchResults, SearchSuggestions } from '../types/search'
import { apiGet } from './apiClient'

export function fetchSuggestions(query: string, signal?: AbortSignal): Promise<SearchSuggestions> {
  return apiGet<SearchSuggestions>(`/api/search/suggestions?q=${encodeURIComponent(query)}`, signal)
}

export function fetchSearchResults(query: string, signal?: AbortSignal): Promise<SearchResults> {
  return apiGet<SearchResults>(`/api/search?q=${encodeURIComponent(query)}`, signal)
}
