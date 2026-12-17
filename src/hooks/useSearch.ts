import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchSearchResults, fetchSuggestions } from '../services/searchService'
import { useDebouncedValue } from './useDebouncedValue'

// Waits for a short pause in typing before asking the server, so a fast
// typist doesn't send a request for every letter.
const TYPING_PAUSE_MS = 120

/** Live suggestions for the text typed so far. */
export function useSearchSuggestions(query: string, enabled: boolean) {
  const debounced = useDebouncedValue(query.trim(), TYPING_PAUSE_MS)
  const result = useQuery({
    queryKey: ['search-suggestions', debounced.toLowerCase()],
    queryFn: ({ signal }) => fetchSuggestions(debounced, signal),
    enabled,
    // Short: suggestions include live stock.
    staleTime: 15_000,
    // Keep showing the previous suggestions while the next ones load,
    // so the list doesn't flash empty between letters.
    placeholderData: keepPreviousData,
  })
  return { ...result, settledQuery: debounced, isTyping: debounced !== query.trim() }
}

/** Every product matching the query, for the search results page. */
export function useSearchResults(query: string) {
  const text = query.trim()
  return useQuery({
    queryKey: ['search-results', text.toLowerCase()],
    queryFn: ({ signal }) => fetchSearchResults(text, signal),
    enabled: text.length > 0,
  })
}
