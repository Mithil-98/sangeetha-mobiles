import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { easePremium } from '../../utils/motion'
import type { PhoneView } from './PhoneVisual'
import { PhoneVisual } from './PhoneVisual'

interface ProductGalleryProps {
  productName: string
  colorName: string
  colorHex: string
  lensCount: 2 | 3
}

const views: { id: PhoneView; label: string }[] = [
  { id: 'back', label: 'Back' },
  { id: 'front', label: 'Front' },
]

/** Large product view with thumbnails. Cross-fades when the colour or view changes. */
export function ProductGallery({ productName, colorName, colorHex, lensCount }: ProductGalleryProps) {
  const [view, setView] = useState<PhoneView>('back')

  return (
    <div>
      <div
        role="img"
        aria-label={`${productName} in ${colorName}, ${view} view`}
        className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[2rem] border border-line bg-surface lg:aspect-square"
      >
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-canvas to-transparent" />
        <AnimatePresence mode="wait">
          <motion.div
            key={`${colorHex}-${view}`}
            className="relative h-[78%] lg:h-[72%]"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.97 }}
            transition={{ duration: 0.45, ease: easePremium }}
          >
            <PhoneVisual colorHex={colorHex} lensCount={lensCount} view={view} className="h-full" />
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
            className={`flex size-16 items-center justify-center rounded-2xl border bg-surface transition duration-300 ease-premium sm:size-24 ${
              view === option.id ? 'border-ink' : 'border-line hover:border-ink-subtle'
            }`}
          >
            <PhoneVisual
              colorHex={colorHex}
              lensCount={lensCount}
              view={option.id}
              className="w-[30%] shadow-none"
            />
          </button>
        ))}
      </div>
    </div>
  )
}
