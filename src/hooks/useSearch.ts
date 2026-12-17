import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { SearchRequest } from '../services/searchService'
import { fetchPopularSearches, fetchSearchResults, fetchSuggestions } from '../services/searchService'
import { useDebouncedValue } from './useDebouncedValue'

// Waits for a short pause in typing before asking the server, so a fast
// typist doesn't send a request for every letter. Each new request also
// cancels the one before it (TanStack Query aborts the old signal).
const TYPING_PAUSE_MS = 150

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

// ---------------------------------------------------------------------------
// Anonymous search logging: once per search per visit, never per keystroke
// ---------------------------------------------------------------------------

const LOGGED_KEY = 'sangeetha-mobiles.search-logged.v1'
const SOURCE_KEY = 'sangeetha-mobiles.search-source.v1'

function readLogged(): string[] {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(LOGGED_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** Spotlight calls this on Enter, so the results page logs the search as from Spotlight. */
export function markSpotlightSearch(query: string) {
  try {
    window.sessionStorage.setItem(SOURCE_KEY, query.trim().toLowerCase())
  } catch {
    // Storage blocked: the search is logged as from the results page
  }
}

const EVENTS_KEY = 'sangeetha-mobiles.search-events.v1'
const logKey = (request: Pick<SearchRequest, 'q' | 'mode'>) => `${request.mode ?? 'smart'}:${request.q.trim().toLowerCase()}`

function readEvents(): Record<string, number> {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(EVENTS_KEY) ?? '{}')
    return saved && typeof saved === 'object' ? (saved as Record<string, number>) : {}
  } catch {
    return {}
  }
}

function rememberEvent(request: SearchRequest, id: number) {
  try {
    const events = Object.entries({ ...readEvents(), [logKey(request)]: id }).slice(-50)
    window.sessionStorage.setItem(EVENTS_KEY, JSON.stringify(Object.fromEntries(events)))
  } catch {
    // Storage blocked: clicks are logged without the search they came from
  }
}

/** The logged search a result click belongs to (anonymous id), if any. */
export function searchEventIdFor(request: Pick<SearchRequest, 'q' | 'mode'>): number | null {
  const id = readEvents()[logKey(request)]
  return typeof id === 'number' ? id : null
}

/** Whether to log this search, and from where. Each search is logged once per visit. */
function claimLog(request: SearchRequest): Pick<SearchRequest, 'log' | 'source'> {
  const key = logKey(request)
  try {
    const logged = readLogged()
    if (logged.includes(key)) return { log: false }
    window.sessionStorage.setItem(LOGGED_KEY, JSON.stringify([...logged, key].slice(-100)))
    const fromSpotlight = window.sessionStorage.getItem(SOURCE_KEY) === request.q.trim().toLowerCase()
    if (fromSpotlight) window.sessionStorage.removeItem(SOURCE_KEY)
    return { log: true, source: fromSpotlight ? 'spotlight' : 'results_page' }
  } catch {
    return { log: false }
  }
}

/**
 * Every product matching the search, with facet counts for the page's
 * filters. Results stay cached for a while, so coming Back from a phone
 * shows them at once (no loading skeleton), at the same scroll position.
 */
export function useSearchResults(request: SearchRequest) {
  const text = request.q.trim()
  // Logging details aren't part of what was searched, so not of the cache key.
  const keyParts = { ...request, log: undefined, source: undefined }
  return useQuery({
    queryKey: ['search-results', { ...keyParts, q: text.toLowerCase() }],
    queryFn: async (context) => {
      const logging = claimLog(request)
      // The one request that logs the search isn't cancelled when the page
      // re-renders (TanStack Query only cancels when the signal is read), so
      // its search id is never lost and the search is logged exactly once.
      const signal = logging.log ? undefined : context.signal
      const data = await fetchSearchResults({ ...request, q: text, ...logging }, signal)
      if (data.searchEventId) rememberEvent(request, data.searchEventId)
      return data
    },
    enabled: text.length > 0,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    // A filter change keeps the current results on screen until the new
    // counts arrive; a new search shows the loading state instead.
    placeholderData: (previous, previousQuery) => {
      const before = previousQuery?.queryKey[1] as { q?: string; mode?: string } | undefined
      return before?.q === text.toLowerCase() && before?.mode === keyParts.mode ? previous : undefined
    },
  })
}

/** Real popular searches from the anonymous logs (empty until there are enough). */
export function usePopularSearches(enabled: boolean) {
  return useQuery({
    queryKey: ['search-popular'],
    queryFn: ({ signal }) => fetchPopularSearches(signal),
    enabled,
    staleTime: 5 * 60_000,
  })
}
