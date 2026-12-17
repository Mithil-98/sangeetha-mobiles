import type { KeyboardEvent } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import type { SortId } from '../../utils/catalogueFilters'
import { sortOptions } from '../../utils/catalogueFilters'
import { easePremium } from '../../utils/motion'

interface SortSelectProps {
  value: SortId
  onChange: (value: SortId) => void
  /** Name for the default order, e.g. "Best match" on search results. */
  defaultLabel?: string
}

/**
 * Custom sort dropdown. Unlike the browser's built-in <select>, its list is
 * drawn by us, so it always opens inside the screen and matches the design.
 * It follows the WAI-ARIA "listbox" pattern so it stays fully accessible:
 * arrow keys, Home/End, Enter or Space to choose, Escape to close.
 */
export function SortSelect({ value, onChange, defaultLabel }: SortSelectProps) {
  const labelOf = (option: (typeof sortOptions)[number]) =>
    option.id === 'featured' && defaultLabel ? defaultLabel : option.label
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const id = useId()
  const labelId = `${id}-label`
  const buttonId = `${id}-button`

  const selectedIndex = Math.max(0, sortOptions.findIndex((option) => option.id === value))

  // While open: move keyboard focus into the list, and close on outside clicks.
  useEffect(() => {
    if (!open) return
    listRef.current?.focus()
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const openList = () => {
    setActiveIndex(selectedIndex)
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  const choose = (index: number) => {
    onChange(sortOptions[index].id)
    close()
  }

  const handleButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openList()
    }
  }

  const handleListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = sortOptions.length - 1
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((index) => Math.min(index + 1, last))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((index) => Math.max(index - 1, 0))
        break
      case 'Home':
        event.preventDefault()
        setActiveIndex(0)
        break
      case 'End':
        event.preventDefault()
        setActiveIndex(last)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(activeIndex)
        break
      case 'Escape':
        event.preventDefault()
        close()
        break
      case 'Tab':
        setOpen(false)
        break
    }
  }

  return (
    <div ref={rootRef} className="flex min-w-0 flex-1 items-center gap-2 text-sm sm:flex-none">
      {/* Visible from tablet width up; on phones it is read only by screen readers */}
      <span id={labelId} className="sr-only shrink-0 text-ink-muted sm:not-sr-only">
        Sort by
      </span>

      <div className="relative min-w-0 flex-1 sm:flex-none">
        <button
          ref={buttonRef}
          id={buttonId}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={`${labelId} ${buttonId}`}
          onClick={() => (open ? setOpen(false) : openList())}
          onKeyDown={handleButtonKeyDown}
          className="flex w-full items-center justify-between gap-3 rounded-full border border-line bg-surface py-2 pr-3 pl-4 font-medium transition duration-300 ease-premium hover:border-ink sm:min-w-48"
        >
          <span className="truncate">{labelOf(sortOptions[selectedIndex])}</span>
          <ChevronDown
            aria-hidden="true"
            className={`size-4 shrink-0 transition duration-300 ease-premium ${open ? 'rotate-180' : ''}`}
          />
        </button>

        <AnimatePresence>
          {open && (
            <motion.ul
              ref={listRef}
              role="listbox"
              tabIndex={-1}
              aria-labelledby={labelId}
              aria-activedescendant={`${id}-option-${activeIndex}`}
              onKeyDown={handleListKeyDown}
              // Anchored to the button's right edge, so it grows leftwards
              // and can never run off the right side of the screen.
              className="absolute top-full right-0 z-20 mt-2 w-max max-w-[calc(100vw-2.5rem)] min-w-full origin-top-right rounded-2xl border border-line bg-surface p-1.5 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.25)] focus:outline-none"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -4 }}
              transition={{ duration: 0.2, ease: easePremium }}
            >
              {sortOptions.map((option, index) => {
                const selected = index === selectedIndex
                return (
                  <li
                    key={option.id}
                    id={`${id}-option-${index}`}
                    role="option"
                    aria-selected={selected}
                    onClick={() => choose(index)}
                    onPointerMove={() => setActiveIndex(index)}
                    className={`flex cursor-pointer items-center justify-between gap-6 rounded-xl px-3 py-2.5 ${
                      index === activeIndex ? 'bg-canvas' : ''
                    } ${selected ? 'font-semibold' : ''}`}
                  >
                    {labelOf(option)}
                    <Check
                      aria-hidden="true"
                      className={`size-4 ${selected ? 'opacity-100' : 'opacity-0'}`}
                    />
                  </li>
                )
              })}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
