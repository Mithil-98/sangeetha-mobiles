// A small list of phones saved in this browser's localStorage, shared by
// the wishlist and recently viewed. Only enough to recognise each phone is
// saved (slug, brand, name, colour); prices and stock are always loaded
// fresh from the catalogue, never from here.
//
// Lists stay in step across open tabs through the "storage" event.

export interface SavedPhone {
  slug: string
  brand: string
  name: string
  /** Colour for a small picture */
  colorHex: string | null
}

export interface SavedPhoneList {
  get: () => SavedPhone[]
  subscribe: (listener: () => void) => () => void
  /** Replaces the whole list (newest first), keeping at most `max` */
  set: (items: SavedPhone[]) => void
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const HEX = /^#[0-9a-f]{6}$/i

function isSavedPhone(value: unknown): value is SavedPhone {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.slug === 'string' &&
    SLUG.test(item.slug) &&
    typeof item.brand === 'string' &&
    item.brand.length <= 80 &&
    typeof item.name === 'string' &&
    item.name.length <= 120 &&
    (item.colorHex === null || (typeof item.colorHex === 'string' && HEX.test(item.colorHex)))
  )
}

export function createSavedPhoneList(storageKey: string, max: number): SavedPhoneList {
  const listeners = new Set<() => void>()
  const empty: SavedPhone[] = []

  const load = (): SavedPhone[] => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      if (!saved) return empty
      const parsed: unknown = JSON.parse(saved)
      if (!Array.isArray(parsed)) return empty
      // Saved data could have been edited by hand: check every entry.
      const items: SavedPhone[] = []
      for (const value of parsed) {
        if (isSavedPhone(value) && !items.some((item) => item.slug === value.slug)) {
          items.push({ slug: value.slug, brand: value.brand, name: value.name, colorHex: value.colorHex })
        }
      }
      return items.slice(0, max)
    } catch {
      return empty
    }
  }

  let items = load()
  const notify = () => listeners.forEach((listener) => listener())

  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) {
      items = load()
      notify()
    }
  })

  return {
    get: () => items,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set: (next) => {
      items = next.slice(0, max)
      try {
        if (items.length) window.localStorage.setItem(storageKey, JSON.stringify(items))
        else window.localStorage.removeItem(storageKey)
      } catch {
        // Storage full or blocked: the list still works until the page closes.
      }
      notify()
    },
  }
}
