import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { ArrowRight, ChevronUp, X } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import { useCompare } from '../../hooks/useCompare'
import { MAX_COMPARE } from '../../store/compareStore'
import { easePremium } from '../../utils/motion'
import { tintedCanvas } from '../../utils/pageTint'
import { fullProductName } from '../../utils/productName'
import { PhoneVisual } from '../product/PhoneVisual'
import { CompareQuickLook } from './CompareQuickLook'

/**
 * A small glass bar at the bottom of the screen while phones are chosen to
 * compare: what's chosen, and a button to open the comparison.
 */
export function CompareTray() {
  const compare = useCompare()
  const { pathname } = useLocation()
  // Not shown on the compare page itself, or at checkout.
  const visible = compare.items.length > 0 && !['/compare', '/checkout'].includes(pathname)
  // The quick look: the chosen phones side by side, above the bar.
  const [lookOpen, setLookOpen] = useState(false)

  return (
    <>
      {/* Changes are said aloud from here, wherever the button was pressed. */}
      <p aria-live="polite" className="sr-only">
        {compare.message}
      </p>
      {/* Room at the end of the page, so the bar never hides the footer. */}
      {visible && <div aria-hidden="true" className="h-28" />}
      <AnimatePresence>
        {visible && (
          <motion.aside
            key="compare-tray"
            aria-label="Compare"
            className="glass-panel fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center gap-3 rounded-[1.75rem] p-2.5 pl-3 font-ui sm:bottom-5 sm:gap-4"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.35, ease: easePremium }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && lookOpen) {
                event.stopPropagation()
                setLookOpen(false)
              }
            }}
          >
            <AnimatePresence>
              {lookOpen && (
                <motion.div
                  id="compare-quick-look"
                  className="glass-panel absolute inset-x-0 bottom-full mb-2 max-h-[min(60vh,26rem)] overflow-y-auto overscroll-contain rounded-[1.5rem] p-4"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.25, ease: easePremium }}
                >
                  <CompareQuickLook items={compare.items} />
                </motion.div>
              )}
            </AnimatePresence>
            <ul className="flex shrink-0 gap-1.5" aria-label={`${compare.items.length} of ${MAX_COMPARE} phones chosen`}>
              {Array.from({ length: MAX_COMPARE }, (_, index) => {
                const item = compare.items[index]
                if (!item) {
                  return (
                    <li
                      key={`empty-${index}`}
                      aria-hidden="true"
                      className="h-12 w-10 rounded-xl border border-dashed border-black/15"
                    />
                  )
                }
                const name = fullProductName(item.brand, item.name)
                return (
                  <li key={item.slug} className="group relative">
                    <span
                      className="flex h-12 w-10 items-center justify-center rounded-xl ring-1 ring-black/5"
                      style={{ backgroundColor: tintedCanvas(item.colorHex ?? '#8e8e95') }}
                      title={name}
                    >
                      <PhoneVisual colorHex={item.colorHex ?? '#8e8e95'} lensCount={getPlaceholderArt(item.slug).lensCount}
            kind={getPlaceholderArt(item.slug).kind} className="h-[72%] shadow-none" />
                      <span className="sr-only">{name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => compare.remove(item.slug)}
                      aria-label={`Remove ${name} from compare`}
                      className="absolute -top-1.5 -right-1.5 inline-flex size-5 items-center justify-center rounded-full bg-ink text-canvas shadow ring-2 ring-white transition hover:scale-110"
                    >
                      <X className="size-3" strokeWidth={2.5} />
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="min-w-0 flex-1 text-sm leading-tight text-ink-muted max-[22rem]:hidden">
              {compare.items.length < 2 ? 'Choose another phone to compare' : `${compare.items.length} phones chosen`}
            </p>
            <button
              type="button"
              onClick={() => setLookOpen((open) => !open)}
              aria-expanded={lookOpen}
              aria-controls="compare-quick-look"
              aria-label="Quick look at the chosen phones"
              title="Quick look"
              className="ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white/70 transition duration-300 ease-premium hover:bg-white"
            >
              <ChevronUp aria-hidden="true" className={`size-4 transition duration-300 ease-premium motion-reduce:transition-none ${lookOpen ? 'rotate-180' : ''}`} />
            </button>
            <Link
              to="/compare"
              className=" inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
            >
              Compare
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  )
}
