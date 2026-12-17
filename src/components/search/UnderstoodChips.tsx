import {
  ArrowUpDown,
  Layers,
  Repeat,
  HardDrive,
  IndianRupee,
  Info,
  MapPin,
  PackageCheck,
  Palette,
  Tag,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import type { UnderstoodPart } from '../../types/search'

const ICONS: Record<UnderstoodPart['kind'], LucideIcon> = {
  brand: Tag,
  price: IndianRupee,
  storage: HardDrive,
  colour: Palette,
  stock: PackageCheck,
  store: MapPin,
  sort: ArrowUpDown,
  combo: Layers,
  exchange: Repeat,
}

interface UnderstoodChipsProps {
  parts: UnderstoodPart[]
  /** In the search panel: put the search without this part in the box. */
  onRemove?: (without: string) => void
  /** On the results page: the address of the search without this part. */
  linkTo?: (without: string) => string
  /** "glass" for the search panel, "solid" for pages. */
  tone?: 'glass' | 'solid'
  className?: string
}

/**
 * What smart search understood ("Samsung", "Under ₹1,30,000", "In stock"),
 * as chips. Each has a cross to take that part out of the search.
 */
export function UnderstoodChips({ parts, onRemove, linkTo, tone = 'solid', className = '' }: UnderstoodChipsProps) {
  if (parts.length === 0) return null
  const chip =
    tone === 'glass'
      ? 'bg-white/65 ring-1 ring-black/[0.07] shadow-[inset_0_1px_0_rgb(255_255_255/0.8)]'
      : 'border border-line bg-surface'
  const cross =
    'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.07] hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink'

  return (
    <ul aria-label="Understood from your search" className={`flex flex-wrap gap-2 ${className}`}>
      {parts.map((part, index) => {
        const Icon = ICONS[part.kind] ?? Tag
        const label = `Remove ${part.label}`
        return (
          <li
            key={`${part.kind}-${part.label}-${index}`}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-sm text-ink ${chip}`}
          >
            <Icon aria-hidden="true" className="size-3.5 shrink-0 text-ink-muted" strokeWidth={2} />
            <span className="min-w-0 break-words">{part.label}</span>
            {linkTo ? (
              <Link to={linkTo(part.without)} aria-label={label} title={label} className={cross}>
                <X className="size-3.5" strokeWidth={2.25} />
              </Link>
            ) : onRemove ? (
              <button
                type="button"
                onClick={() => onRemove(part.without)}
                aria-label={label}
                title={label}
                className={cross}
              >
                <X className="size-3.5" strokeWidth={2.25} />
              </button>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/** A short, honest note about what search can't do yet. */
export function SmartNote({ note, className = '' }: { note: string | null | undefined; className?: string }) {
  if (!note) return null
  return (
    <p className={`flex items-start gap-2 text-sm text-ink-muted ${className}`}>
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
      <span className="min-w-0">{note}</span>
    </p>
  )
}
