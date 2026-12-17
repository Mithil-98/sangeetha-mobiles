import { useSyncExternalStore } from 'react'
import {
  clearSearchHistory,
  forgetSearch,
  getSearchHistory,
  rememberSearch,
  subscribeToSearchHistory,
} from '../store/searchHistoryStore'

/** Recent searches on this device, newest first, and ways to change them. */
export function useSearchHistory() {
  const searches = useSyncExternalStore(subscribeToSearchHistory, getSearchHistory)
  return { searches, remember: rememberSearch, forget: forgetSearch, clear: clearSearchHistory }
}
