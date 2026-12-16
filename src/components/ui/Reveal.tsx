import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { easePremium } from '../../utils/motion'

interface RevealProps {
  children: ReactNode
  /** Seconds to wait before animating, for staggering several items. */
  delay?: number
  /** Render as a list item when used directly inside a <ul>. */
  as?: 'div' | 'li'
  className?: string
}

/** Fades and slides its content up the first time it scrolls into view. */
export function Reveal({ children, delay = 0, as = 'div', className }: RevealProps) {
  const Component = as === 'li' ? motion.li : motion.div

  return (
    <Component
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.7, ease: easePremium, delay }}
    >
      {children}
    </Component>
  )
}
