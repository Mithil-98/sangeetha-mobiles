import type { MotionValue } from 'motion/react'
import { motion, useTransform } from 'motion/react'
import { easePremium } from '../../utils/motion'
import { PhoneVisual } from '../product/PhoneVisual'

interface HeroPhonesProps {
  /** Pointer position across the hero, from -0.5 (left/top) to 0.5 (right/bottom). */
  pointerX: MotionValue<number>
  pointerY: MotionValue<number>
  /** True while the pointer is over the hero: the phones fan out further. */
  spread: boolean
}

// Each phone sits at a different depth (z), so it moves by a different
// amount when the group tilts, which creates a real sense of 3D parallax.
const phones = [
  {
    colorHex: '#3C3C3D', lensCount: 3, position: 'left-[6%] top-[16%] w-[30%]',
    rotate: -14, z: -60, spreadX: -28, float: { duration: 6.5, delay: 0.4 }, enterDelay: 0.35,
  },
  {
    colorHex: '#F2C6D2', lensCount: 2, position: 'right-[6%] top-[16%] w-[30%]',
    rotate: 14, z: -30, spreadX: 28, float: { duration: 7, delay: 1.1 }, enterDelay: 0.45,
  },
  {
    colorHex: '#BFA48F', lensCount: 3, position: 'left-[33%] top-[4%] w-[34%]',
    rotate: 0, z: 40, spreadX: 0, float: { duration: 5.5, delay: 0 }, enterDelay: 0.25,
  },
] as const

/** Three floating phones that tilt in 3D to follow the pointer. */
export function HeroPhones({ pointerX, pointerY, spread }: HeroPhonesProps) {
  // Tilt the whole group towards the pointer.
  const rotateY = useTransform(pointerX, [-0.5, 0.5], [-18, 18])
  const rotateX = useTransform(pointerY, [-0.5, 0.5], [12, -12])

  // A soft light that follows the pointer behind the phones.
  const glowX = useTransform(pointerX, [-0.5, 0.5], ['25%', '75%'])
  const glowY = useTransform(pointerY, [-0.5, 0.5], ['30%', '70%'])

  return (
    <div className="relative mx-auto aspect-[5/4] w-full max-w-sm [perspective:1200px] sm:max-w-md lg:aspect-square lg:max-w-none">
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute size-[70%] -translate-1/2 rounded-full bg-[radial-gradient(circle,rgba(191,164,143,0.35),transparent_65%)] blur-2xl"
        style={{ left: glowX, top: glowY }}
      />

      <motion.div
        className="absolute inset-0 [transform-style:preserve-3d]"
        style={{ rotateX, rotateY }}
      >
        {phones.map((phone) => (
          // 1. Entrance: rise into place once, on page load
          <motion.div
            key={phone.colorHex}
            className={`absolute ${phone.position} [transform-style:preserve-3d]`}
            initial={{ opacity: 0, y: 80, rotate: phone.rotate }}
            animate={{
              opacity: 1,
              y: 0,
              x: spread ? phone.spreadX : 0,
              z: spread ? phone.z * 1.8 : phone.z,
              rotate: spread ? phone.rotate * 1.3 : phone.rotate,
            }}
            transition={{
              opacity: { duration: 1, delay: phone.enterDelay },
              y: { duration: 1.1, ease: easePremium, delay: phone.enterDelay },
              default: { type: 'spring', stiffness: 120, damping: 18 },
            }}
          >
            {/* 2. Idle: a slow, endless float, each phone on its own rhythm */}
            <motion.div
              animate={{ y: [0, -14, 0] }}
              transition={{
                duration: phone.float.duration,
                delay: phone.float.delay,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              <PhoneVisual colorHex={phone.colorHex} lensCount={phone.lensCount} />
            </motion.div>
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}
