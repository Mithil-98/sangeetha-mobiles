import { Check, Plus } from 'lucide-react'
import { useCompare } from '../../hooks/useCompare'
import type { CompareItem } from '../../store/compareStore'
import { fullProductName } from '../../utils/productName'

interface CompareToggleProps {
  item: CompareItem
  /** "card": a small pill on a product card. "page": a full-width button. */
  look?: 'card' | 'page'
}

/**
 * Adds a phone to the compare list, or takes it off. When three are already
 * chosen it stays clickable and explains (via the compare tray) why nothing
 * was added, rather than going silently grey.
 */
export function CompareToggle({ item, look = 'card' }: CompareToggleProps) {
  const compare = useCompare()
  const chosen = compare.has(item.slug)
  const blocked = compare.isFull && !chosen
  const name = fullProductName(item.brand, item.name)

  const Icon = chosen ? Check : Plus
  const styles =
    look === 'card'
      ? `rounded-full px-3 py-1.5 text-xs font-medium shadow-sm ring-1 backdrop-blur-md ${
          chosen ? 'bg-ink text-canvas ring-ink' : 'bg-white/85 text-ink ring-black/10 hover:bg-white'
        }`
      : `w-full justify-center rounded-full border px-7 py-3.5 text-sm font-medium ${
          chosen ? 'border-ink bg-ink text-canvas' : 'border-line bg-surface hover:border-ink'
        }`

  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={chosen ? `Remove ${name} from compare` : `Compare ${name}`}
      title={blocked ? 'You can compare up to 3 phones' : undefined}
      onClick={() => compare.toggle(item)}
      className={`inline-flex items-center gap-1.5 transition duration-300 ease-premium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${styles} ${
        blocked ? 'opacity-60' : ''
      }`}
    >
      <Icon aria-hidden="true" className={look === 'card' ? 'size-3.5' : 'size-4'} strokeWidth={2} />
      {chosen ? (look === 'card' ? 'Comparing' : 'Added to compare') : 'Compare'}
    </button>
  )
}
