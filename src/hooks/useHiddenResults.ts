import { useState } from 'react'

const KEY = 'sangeetha-mobiles.search-hidden.v1'

function load(): string[] {
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((slug): slug is string => typeof slug === 'string').slice(0, 100) : []
  } catch {
    return []
  }
}

/** Phones hidden from search results for this visit (swipe left or "Hide"). */
export function useHiddenResults() {
  const [hidden, setHidden] = useState<string[]>(load)
  const save = (next: string[]) => {
    setHidden(next)
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Storage blocked: hiding still works until the page reloads
    }
  }
  return {
    hidden: new Set(hidden),
    hide: (slug: string) => save([...hidden.filter((item) => item !== slug), slug]),
    showAll: () => save([]),
  }
}
