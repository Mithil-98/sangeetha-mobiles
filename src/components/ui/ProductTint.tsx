import { useEffect } from 'react'
import { motion } from 'motion/react'
import { glowStrength, tintedCanvas } from '../../utils/pageTint'

interface ProductTintProps {
  /** Product colours, most important first (see pickThemeColours). */
  colours: string[]
}

/**
 * Tints the page in the colour of the product being bought, for as long as
 * this component is on screen. It swaps the site's "canvas" colour, so the
 * header and page background change together, then puts it back on leaving.
 * Extra colours (when several phones are bought) appear as soft corner glows.
 */
export function ProductTint({ colours }: ProductTintProps) {
  const [main, second, third] = colours

  useEffect(() => {
    if (!main) return
    const root = document.documentElement
    root.style.setProperty('--color-canvas', tintedCanvas(main))
    return () => {
      root.style.removeProperty('--color-canvas')
    }
  }, [main])

  if (!main) return null

  const glow = (hex: string, emphasis = 0) =>
    `color-mix(in oklab, ${hex} ${glowStrength(hex, emphasis)}%, transparent)`

  const layers = [
    // Centred a little below the header and faded out before reaching it,
    // so there is no hard edge where the header ends.
    `radial-gradient(55% 30% at 50% 26%, ${glow(main, 6)}, transparent 70%)`,
    second && `radial-gradient(45% 40% at 100% 30%, ${glow(second)}, transparent 70%)`,
    third && `radial-gradient(45% 40% at 0% 70%, ${glow(third)}, transparent 70%)`,
  ].filter(Boolean)

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10"
      style={{ background: layers.join(', ') }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8 }}
    />
  )
}
