// Recent searches, saved in this browser's localStorage only. They are never
// sent to the server. Signing out clears them, so the next person on a shared
// computer doesn't see them.
//
// Like the cart, this is a tiny "external store" that React reads through
// useSyncExternalStore (see hooks/useSearchHistory.ts).

const STORAGE_KEY = 'sangeetha-mobiles.search-history.v1'

/** How many recent searches are kept. */
export const MAX_RECENT_SEARCHES = 6
const MAX_LENGTH = 100 // same limit as the search box

const EMPTY: string[] = []
const listeners = new Set<() => void>()
let searches: string[] = load()

/** Trimmed, with runs of spaces made single. */
function tidy(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH)
}

/** "Samsung  Under 1 Lakh" and "samsung under 1 lakh" count as one search. */
function sameSearch(a: string, b: string): boolean {
  return a.toLocaleLowerCase('en-IN') === b.toLocaleLowerCase('en-IN')
}

function load(): string[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) return EMPTY
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return EMPTY
    // Anything in localStorage could have been edited by hand: check it.
    const clean: string[] = []
    for (const value of parsed) {
      if (typeof value !== 'string') continue
      const text = tidy(value)
      if (text && !clean.some((other) => sameSearch(other, text))) clean.push(text)
    }
    return clean.slice(0, MAX_RECENT_SEARCHES)
  } catch {
    // Storage blocked or unreadable: just start with no history.
    return EMPTY
  }
}

function save(next: string[]) {
  searches = next
  try {
    if (next.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage full or blocked: history still works until the page closes.
  }
  for (const listener of listeners) listener()
}

// Keep open tabs in step.
window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    searches = load()
    for (const listener of listeners) listener()
  }
})

export function subscribeToSearchHistory(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSearchHistory(): string[] {
  return searches
}

/** Puts a search at the top of the list (moving it there if already saved). */
export function rememberSearch(text: string) {
  const search = tidy(text)
  if (!search) return
  save([search, ...searches.filter((other) => !sameSearch(other, search))].slice(0, MAX_RECENT_SEARCHES))
}

export function forgetSearch(text: string) {
  save(searches.filter((other) => !sameSearch(other, text)))
}

export function clearSearchHistory() {
  save(EMPTY)
}
