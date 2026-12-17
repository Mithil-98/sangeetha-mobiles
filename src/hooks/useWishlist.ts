import { useSyncExternalStore } from 'react'
import { removeFromWishlist, toggleWishlist, wishlist } from '../store/wishlistStore'

/** The phones saved to the wishlist on this device, and ways to change it. */
export function useWishlist() {
  const items = useSyncExternalStore(wishlist.subscribe, wishlist.get)
  return {
    items,
    has: (slug: string) => items.some((item) => item.slug === slug),
    toggle: toggleWishlist,
    remove: removeFromWishlist,
  }
}
