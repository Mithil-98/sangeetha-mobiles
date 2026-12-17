import type { SearchSuggestions } from '../types/search'
import { apiGet } from './apiClient'

export function fetchSuggestions(query: string, signal?: AbortSignal): Promise<SearchSuggestions> {
  return apiGet<SearchSuggestions>(`/api/search/suggestions?q=${encodeURIComponent(query)}`, signal)
}
