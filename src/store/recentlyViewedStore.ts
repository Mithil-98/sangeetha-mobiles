// Phones the customer opened recently (product page or quick view), kept on
// this device, newest first. Cleared on sign out, like recent searches.

import { createSavedPhoneList, type SavedPhone } from './savedPhones'

export const MAX_RECENTLY_VIEWED = 8

export const recentlyViewed = createSavedPhoneList('sangeetha-mobiles.recently-viewed.v1', MAX_RECENTLY_VIEWED)

/** Puts the phone at the front of the list. */
export function rememberViewed(phone: SavedPhone) {
  const items = recentlyViewed.get()
  if (items[0]?.slug === phone.slug && items[0].colorHex === phone.colorHex) return
  recentlyViewed.set([phone, ...items.filter((item) => item.slug !== phone.slug)])
}

export function clearRecentlyViewed() {
  recentlyViewed.set([])
}
