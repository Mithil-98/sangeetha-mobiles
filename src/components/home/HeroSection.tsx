import { motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import { easePremium } from '../../utils/motion'
import { PhoneVisual } from '../product/PhoneVisual'
import { ButtonLink } from '../ui/ButtonLink'
import { Container } from '../layout/Container'

// Three phones fanned out, each with its own position and entrance delay.
const heroPhones = [
  { colorHex: '#3C3C3D', lensCount: 3, className: 'left-[8%] top-[14%] w-[30%] -rotate-12', delay: 0.35 },
  { colorHex: '#F2C6D2', lensCount: 2, className: 'right-[8%] top-[14%] w-[30%] rotate-12', delay: 0.45 },
  { colorHex: '#BFA48F', lensCount: 3, className: 'left-1/2 top-[4%] w-[34%] -translate-x-1/2', delay: 0.25 },
] as const

export function HeroSection() {
  return (
    <section className="pt-4 sm:pt-6">
      <Container>
        <div className="relative overflow-hidden rounded-[2rem] bg-ink text-canvas">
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

            <div className="relative mx-auto aspect-square w-full max-w-md lg:max-w-none">
              {heroPhones.map((phone) => (
                <motion.div
                  key={phone.colorHex}
                  className={`absolute ${phone.className}`}
                  initial={{ opacity: 0, y: 60 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 1, ease: easePremium, delay: phone.delay }}
                >
                  <PhoneVisual colorHex={phone.colorHex} lensCount={phone.lensCount} />
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  )
}
