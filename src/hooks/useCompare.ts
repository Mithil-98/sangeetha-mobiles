import { useSyncExternalStore } from 'react'
import {
  MAX_COMPARE,
  clearCompare,
  getCompare,
  removeFromCompare,
  subscribeToCompare,
  toggleCompare,
} from '../store/compareStore'

/** The phones chosen to compare, and ways to change the choice. */
export function useCompare() {
  const { items, message } = useSyncExternalStore(subscribeToCompare, getCompare)
  return {
    items,
    message,
    isFull: items.length >= MAX_COMPARE,
    has: (slug: string) => items.some((item) => item.slug === slug),
    toggle: toggleCompare,
    remove: removeFromCompare,
    clear: clearCompare,
  }
}
