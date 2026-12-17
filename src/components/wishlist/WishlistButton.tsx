import { Heart } from 'lucide-react'
import { motion } from 'motion/react'
import { useWishlist } from '../../hooks/useWishlist'
import type { SavedPhone } from '../../store/savedPhones'
import { fullProductName } from '../../utils/productName'

interface WishlistButtonProps {
  phone: SavedPhone
  /** "card": a round heart over a product picture. "page": a full-width button. */
  look?: 'card' | 'page'
  className?: string
}

/** Saves a phone to the wishlist on this device, or takes it off. */
export function WishlistButton({ phone, look = 'card', className = '' }: WishlistButtonProps) {
  const wishlist = useWishlist()
  const saved = wishlist.has(phone.slug)
  const name = fullProductName(phone.brand, phone.name)

  const heart = (
    // key replays the little "pop" each time it's saved
    <motion.span
      key={saved ? 'saved' : 'not-saved'}
      aria-hidden="true"
      className="inline-flex"
      initial={saved ? { scale: 0.6 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 14 }}
    >
      <Heart
        className={`${look === 'card' ? 'size-[18px]' : 'size-4'} transition-colors duration-300 ${
          saved ? 'fill-[#e0245e] text-[#e0245e]' : ''
        }`}
        strokeWidth={1.9}
      />
    </motion.span>
  )

  if (look === 'card') {
    return (
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`Save ${name} to wishlist`}
        title={saved ? 'Saved to wishlist' : 'Save to wishlist'}
        onClick={() => wishlist.toggle(phone)}
        className={`inline-flex size-9 items-center justify-center rounded-full bg-white/85 text-ink shadow-sm ring-1 ring-black/10 backdrop-blur-md transition duration-300 ease-premium hover:bg-white active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${className}`}
      >
        {heart}
      </button>
    )
  }

  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => wishlist.toggle(phone)}
      className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full border px-7 py-3.5 text-sm font-medium transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
        saved ? 'border-ink bg-surface' : 'border-line bg-surface hover:border-ink'
      } ${className}`}
    >
      {heart}
      {saved ? 'Saved to wishlist' : 'Save to wishlist'}
      <span className="sr-only">: {name}</span>
    </button>
  )
}
