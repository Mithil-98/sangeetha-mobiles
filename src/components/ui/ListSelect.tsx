import type { KeyboardEvent } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { easePremium } from '../../utils/motion'

export interface ListSelectOption {
  value: string
  label: string
  /** Shown on the right, e.g. a price */
  detail?: string
  /** A quiet note under the label, e.g. "sold out" */
  note?: string
}

interface ListSelectProps {
  /** Accessible name (read by screen readers, not shown) */
  label: string
  value: string
  options: ListSelectOption[]
  onChange: (value: string) => void
  placeholder: string
  disabled?: boolean
}

/**
 * A dropdown whose list we draw ourselves (the WAI-ARIA listbox pattern,
 * like the catalogue's sort menu). Unlike a native <select>, its list is
 * exactly as wide as the field and scrolls within a set height, so it opens
 * inside the screen on every phone, and long labels wrap instead of being
 * cut off. Arrow keys, Home/End, Enter or Space, Escape and Tab all work.
 */
export function ListSelect({ label, value, options, onChange, placeholder, disabled = false }: ListSelectProps) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  // Opens downwards, or upwards when the field is low on the screen; its
  // height is capped to the room on that side.
  const [placement, setPlacement] = useState<{ up: boolean; maxHeight: number }>({ up: false, maxHeight: 288 })
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const id = useId()
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined

  useEffect(() => {
    if (!open) return
    listRef.current?.focus({ preventScroll: true })
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  // Keep the highlighted option in view as the arrow keys move through a long list.
  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex, id])

  const openList = () => {
    if (disabled || options.length === 0) return
    setActiveIndex(Math.max(0, selectedIndex))
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) {
      const viewport = window.visualViewport?.height ?? window.innerHeight
      const below = viewport - rect.bottom - 16
      const above = rect.top - 16
      const wanted = Math.min(288, options.length * 52 + 16)
      const up = below < wanted && above > below
      setPlacement({ up, maxHeight: Math.max(120, Math.min(288, up ? above : below)) })
    }
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  const choose = (index: number) => {
    onChange(options[index].value)
    close()
  }

  const handleButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openList()
    }
  }

  const handleListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = options.length - 1
    const keys: Record<string, () => void> = {
      ArrowDown: () => setActiveIndex((index) => Math.min(index + 1, last)),
      ArrowUp: () => setActiveIndex((index) => Math.max(index - 1, 0)),
      Home: () => setActiveIndex(0),
      End: () => setActiveIndex(last),
      Enter: () => choose(activeIndex),
      ' ': () => choose(activeIndex),
      Escape: close,
    }
    if (event.key === 'Tab') setOpen(false)
    const action = keys[event.key]
    if (action) {
      event.preventDefault()
      action()
    }
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={selected ? `${label}: ${selected.label}${selected.detail ? `, ${selected.detail}` : ''}` : label}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={handleButtonKeyDown}
        className="flex h-11 w-full min-w-0 items-center gap-2 rounded-2xl border border-line bg-surface pr-3 pl-3 text-left text-sm transition duration-300 ease-premium hover:border-ink-subtle focus-visible:border-ink focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-ink-muted'}`}>
          {selected ? selected.label : placeholder}
        </span>
        {selected?.detail && <span className="shrink-0 font-medium tabular-nums">{selected.detail}</span>}
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 transition duration-300 ease-premium motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            ref={listRef}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-option-${activeIndex}`}
            onKeyDown={handleListKeyDown}
            // Exactly the field's width (never wider than the screen), and
            // scrolls inside the room left on the screen.
            style={{ maxHeight: placement.maxHeight }}
            className={`absolute inset-x-0 z-30 overflow-y-auto ${placement.up ? 'bottom-full mb-2 origin-bottom' : 'top-full mt-2 origin-top'} overscroll-contain rounded-2xl border border-line bg-surface p-1.5 text-sm shadow-[0_16px_40px_-16px_rgba(0,0,0,0.25)] focus:outline-none`}
            initial={{ opacity: 0, scale: 0.98, y: placement.up ? 4 : -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: placement.up ? 4 : -4 }}
            transition={{ duration: 0.18, ease: easePremium }}
          >
            {options.map((option, index) => {
              const isSelected = index === selectedIndex
              return (
                <li
                  key={option.value}
                  id={`${id}-option-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => choose(index)}
                  onPointerMove={() => setActiveIndex(index)}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2.5 ${
                    index === activeIndex ? 'bg-canvas' : ''
                  } ${isSelected ? 'font-semibold' : ''}`}
                >
                  <Check
                    aria-hidden="true"
                    className={`mt-0.5 size-4 shrink-0 ${isSelected ? 'opacity-100' : 'opacity-0'}`}
                  />
                  <span className="min-w-0 flex-1 break-words">
                    {option.label}
                    {option.note && <span className="block text-xs font-normal text-ink-muted">{option.note}</span>}
                  </span>
                  {option.detail && <span className="shrink-0 tabular-nums">{option.detail}</span>}
                </li>
              )
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
