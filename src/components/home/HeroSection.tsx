import type { PointerEvent } from 'react'
import { useState } from 'react'
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { easePremium } from '../../utils/motion'
import { HeroPhones } from './HeroPhones'
import { ButtonLink } from '../ui/ButtonLink'
import { Container } from '../layout/Container'

export function HeroSection() {
  const reduceMotion = useReducedMotion()
  const [hovering, setHovering] = useState(false)

  // Pointer position across the hero panel (-0.5 to 0.5). Springs smooth
  // the movement so the phones glide rather than snap.
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const pointerX = useSpring(rawX, { stiffness: 90, damping: 20 })
  const pointerY = useSpring(rawY, { stiffness: 90, damping: 20 })

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    // Only for mouse/trackpad, and not for visitors who prefer less motion.
    if (reduceMotion || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    rawX.set((event.clientX - rect.left) / rect.width - 0.5)
    rawY.set((event.clientY - rect.top) / rect.height - 0.5)
  }

  const handlePointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (!reduceMotion && event.pointerType === 'mouse') setHovering(true)
  }

  const handlePointerLeave = () => {
    setHovering(false)
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <section className="pt-4 sm:pt-6">
      <Container>
        <div
          className="relative overflow-hidden rounded-[2rem] bg-ink text-canvas"
          onPointerMove={handlePointerMove}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
        >
          {/* Faint glow behind the phones */}
          <div className="pointer-events-none absolute -right-32 -bottom-32 size-[36rem] rounded-full bg-[radial-gradient(circle,rgba(191,164,143,0.22),transparent_65%)]" />

          <div className="relative grid items-center gap-10 px-6 py-16 sm:px-12 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:px-16 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, ease: easePremium }}
            >
              <p className="text-xs font-medium tracking-[0.3em] text-canvas/60 uppercase">
                The flagship collection
              </p>
              <h1 className="mt-6 text-5xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
                Flagship phones.
                <br />
                <span className="text-canvas/55">Effortlessly chosen.</span>
              </h1>
              <p className="mt-6 max-w-md text-lg text-canvas/70">
                Compare every colour and storage option, check live stock at
                a store near you, and pick up the same day.
              </p>
              <div className="mt-10 flex flex-wrap gap-3">
                <ButtonLink to="/smartphones" variant="inverted">
                  Shop smartphones
                  <ArrowRight className="size-4" />
                </ButtonLink>
                <ButtonLink to="/stores" variant="outline-inverted">
                  Find a store
                </ButtonLink>
              </div>
            </motion.div>

            <HeroPhones pointerX={pointerX} pointerY={pointerY} spread={hovering} />
          </div>
        </div>
      </Container>
    </section>
  )
}
