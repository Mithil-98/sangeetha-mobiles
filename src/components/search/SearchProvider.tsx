import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { SearchContext } from '../../context/searchContext'
import { SearchOverlay } from './SearchOverlay'

/** True when the key press is going into a text box, so "/" shouldn't open search. */
function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

/**
 * Holds whether the search is open, renders it, and listens for the
 * keyboard shortcuts: Ctrl+K (Cmd+K on a Mac) or "/".
 */
export function SearchProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const openSearch = useCallback(() => setIsOpen(true), [])
  const closeSearch = useCallback(() => setIsOpen(false), [])
  const value = useMemo(() => ({ isOpen, openSearch, closeSearch }), [isOpen, openSearch, closeSearch])

  useEffect(() => {
    // The browser's Back and Forward buttons close it. (Choosing a
    // suggestion closes it too; nothing else on the page can be clicked
    // while it is open.)
    const handleBackOrForward = () => setIsOpen(false)

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setIsOpen((open) => !open)
      } else if (event.key === '/' && !isTyping(event.target) && !event.ctrlKey && !event.metaKey) {
        event.preventDefault()
        setIsOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('popstate', handleBackOrForward)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('popstate', handleBackOrForward)
    }
  }, [])

  return (
    <SearchContext value={value}>
      {children}
      <SearchOverlay open={isOpen} onClose={closeSearch} />
    </SearchContext>
  )
}
