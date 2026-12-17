// Phones the customer has saved for later (the heart button), kept on this
// device. Newest first.

import { createSavedPhoneList, type SavedPhone } from './savedPhones'

export const MAX_WISHLIST = 50

export const wishlist = createSavedPhoneList('sangeetha-mobiles.wishlist.v1', MAX_WISHLIST)

export function toggleWishlist(phone: SavedPhone): 'added' | 'removed' {
  const items = wishlist.get()
  if (items.some((item) => item.slug === phone.slug)) {
    wishlist.set(items.filter((item) => item.slug !== phone.slug))
    return 'removed'
  }
  wishlist.set([phone, ...items])
  return 'added'
}

export function removeFromWishlist(slug: string) {
  wishlist.set(wishlist.get().filter((item) => item.slug !== slug))
}
