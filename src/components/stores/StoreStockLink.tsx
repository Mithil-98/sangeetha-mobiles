import { MapPin } from 'lucide-react'
import { Link } from 'react-router'

interface StoreStockLinkProps {
  sku: string
  onClick?: () => void
  className?: string
}

/** Opens the store locator with this exact option's live stock at every store. */
export function StoreStockLink({ sku, onClick, className = '' }: StoreStockLinkProps) {
  return (
    <Link
      to={`/stores?sku=${encodeURIComponent(sku)}`}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 text-sm font-medium text-ink underline-offset-4 hover:underline ${className}`}
    >
      <MapPin aria-hidden="true" className="size-4" strokeWidth={1.75} />
      Check store stock
    </Link>
  )
}
