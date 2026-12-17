// The phones chosen to compare (up to 3), saved in this browser's
// localStorage so the choice survives moving between pages and refreshing.
//
// Only enough to show the compare tray is saved (slug, brand, name, colour).
// The compare page always loads fresh prices and stock from the API.

import { fullProductName } from '../utils/productName'

const STORAGE_KEY = 'sangeetha-mobiles.compare.v1'

/** Most phones that can be compared side by side. */
export const MAX_COMPARE = 3

export interface CompareItem {
  slug: string
  brand: string
  name: string
  /** Colour for the small picture in the tray */
  colorHex: string | null
}

export interface CompareState {
  items: CompareItem[]
  /** Said to screen readers after a change, e.g. "Added iPhone 16 to compare." */
  message: string
}

const EMPTY: CompareItem[] = []
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

function isCompareItem(value: unknown): value is CompareItem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.slug === 'string' &&
    SLUG.test(item.slug) &&
    typeof item.brand === 'string' &&
    typeof item.name === 'string' &&
    (item.colorHex === null || (typeof item.colorHex === 'string' && /^#[0-9a-f]{6}$/i.test(item.colorHex)))
  )
}

function load(): CompareItem[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) return EMPTY
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return EMPTY
    // Saved data could have been edited by hand: check every entry.
    const items: CompareItem[] = []
    for (const value of parsed) {
      if (isCompareItem(value) && !items.some((item) => item.slug === value.slug)) {
        items.push({ slug: value.slug, brand: value.brand, name: value.name, colorHex: value.colorHex })
      }
    }
    return items.slice(0, MAX_COMPARE)
  } catch {
    return EMPTY
  }
}

const listeners = new Set<() => void>()
// Read after everything load() uses is defined.
let state: CompareState = { items: load(), message: '' }

function set(items: CompareItem[], message: string) {
  state = { items, message }
  try {
    if (items.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage full or blocked: comparing still works until the page closes.
  }
  for (const listener of listeners) listener()
}

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    state = { items: load(), message: '' }
    for (const listener of listeners) listener()
  }
})

export function subscribeToCompare(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getCompare(): CompareState {
  return state
}

const fullName = (item: CompareItem) => fullProductName(item.brand, item.name)

/** Adds the phone, or removes it if already chosen. Refuses a fourth phone. */
export function toggleCompare(item: CompareItem): 'added' | 'removed' | 'full' {
  if (state.items.some((other) => other.slug === item.slug)) {
    removeFromCompare(item.slug)
    return 'removed'
  }
  if (state.items.length >= MAX_COMPARE) {
    set(state.items, `You can compare up to ${MAX_COMPARE} phones. Remove one first.`)
    return 'full'
  }
  const items = [...state.items, item]
  set(items, `Added ${fullName(item)} to compare. ${items.length} of ${MAX_COMPARE} chosen.`)
  return 'added'
}

export function removeFromCompare(slug: string) {
  const removed = state.items.find((item) => item.slug === slug)
  if (!removed) return
  const items = state.items.filter((item) => item.slug !== slug)
  set(items, `Removed ${fullName(removed)} from compare. ${items.length} of ${MAX_COMPARE} chosen.`)
}

/** Replaces the whole list, e.g. with a budget set or a shared shortlist. */
export function replaceCompare(items: CompareItem[], message: string) {
  const unique = items.filter((item, index) => isCompareItem(item) && items.findIndex((other) => other.slug === item.slug) === index)
  set(unique.slice(0, MAX_COMPARE), message)
}

export function clearCompare() {
  set(EMPTY, 'Compare list cleared.')
}
