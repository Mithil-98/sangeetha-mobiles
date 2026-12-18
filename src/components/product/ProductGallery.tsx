import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { easePremium } from '../../utils/motion'
import { tintedCanvas } from '../../utils/pageTint'
import type { AccessoryKind } from '../../config/placeholderArt'
import type { PhoneView } from './PhoneVisual'
import { PhoneVisual } from './PhoneVisual'

interface ProductGalleryProps {
  productName: string
  colorName: string
  colorHex: string
  lensCount: 2 | 3
  /** Accessories: which drawing to show */
  kind?: AccessoryKind
}

const views: { id: PhoneView; label: string }[] = [
  { id: 'back', label: 'Back' },
  { id: 'front', label: 'Front' },
]

/**
 * Large product view with thumbnails. Cross-fades when the colour or view
 * changes, on the same soft colour tint as the product cards, Quick View,
 * Cart and Checkout (instant under reduced motion).
 */
export function ProductGallery({ productName, colorName, colorHex, lensCount, kind }: ProductGalleryProps) {
  const [view, setView] = useState<PhoneView>('back')
  const tint = { backgroundColor: tintedCanvas(colorHex) }

  return (
    <div>
      <div
        role="img"
        aria-label={`${productName} in ${colorName}, ${view} view`}
        data-tint={colorHex}
        style={tint}
        className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[2rem] border border-line bg-surface transition-colors duration-700 ease-premium motion-reduce:transition-none lg:aspect-square"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-white/45 to-transparent" />
        <AnimatePresence mode="wait">
          <motion.div
            key={`${colorHex}-${view}`}
            className="relative h-[78%] lg:h-[72%]"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.97 }}
            transition={{ duration: 0.45, ease: easePremium }}
          >
            <PhoneVisual colorHex={colorHex} lensCount={lensCount} kind={kind} view={view} className="h-full" />
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-4 flex gap-3" role="group" aria-label="Choose a view">
        {views.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={view === option.id}
            aria-label={`${option.label} view`}
            onClick={() => setView(option.id)}
            style={tint}
            className={`flex size-16 items-center justify-center rounded-2xl border bg-surface transition duration-300 ease-premium motion-reduce:transition-none sm:size-24 ${
              view === option.id ? 'border-ink' : 'border-line hover:border-ink-subtle'
            }`}
          >
            <PhoneVisual
              colorHex={colorHex}
              lensCount={lensCount}
              kind={kind}
              view={option.id}
              className="w-[30%] shadow-none"
            />
          </button>
        ))}
      </div>
    </div>
  )
}
