import { useEffect, useSyncExternalStore } from 'react'
import type { SavedPhone } from '../store/savedPhones'
import { clearRecentlyViewed, recentlyViewed, rememberViewed } from '../store/recentlyViewedStore'

/** Phones opened recently on this device, newest first. */
export function useRecentlyViewed() {
  const items = useSyncExternalStore(recentlyViewed.subscribe, recentlyViewed.get)
  return { items, clear: clearRecentlyViewed }
}

/** Records that this phone is being looked at (once it has loaded). */
export function useRememberViewed(phone: SavedPhone | null) {
  const slug = phone?.slug
  const brand = phone?.brand
  const name = phone?.name
  const colorHex = phone?.colorHex ?? null
  useEffect(() => {
    if (slug && brand && name) rememberViewed({ slug, brand, name, colorHex })
  }, [slug, brand, name, colorHex])
}
