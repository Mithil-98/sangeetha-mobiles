import { createContext, useContext } from 'react'

interface SearchContextValue {
  isOpen: boolean
  openSearch: () => void
  closeSearch: () => void
}

export const SearchContext = createContext<SearchContextValue | null>(null)

/** Opens and closes the Spotlight search from anywhere on the site. */
export function useSearch(): SearchContextValue {
  const value = useContext(SearchContext)
  if (!value) throw new Error('useSearch must be used inside SearchProvider')
  return value
}
