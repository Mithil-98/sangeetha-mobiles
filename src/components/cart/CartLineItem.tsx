import { Fragment } from 'react'
import { Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { getPlaceholderArt } from '../../config/placeholderArt'
import { useCart } from '../../hooks/useCart'
import { MAX_QUANTITY_PER_ITEM } from '../../store/cartStore'
import type { CartItem } from '../../types/cart'
import { getCartItemUrl } from '../../utils/cart'
import { formatStorage } from '../../utils/catalogueFilters'
import { formatPrice } from '../../utils/formatPrice'
import { PhoneVisual } from '../product/PhoneVisual'
import { QuantityStepper } from './QuantityStepper'

interface CartLineItemProps {
  item: CartItem
  /** Called when a link inside the line is followed (closes the drawer). */
  onNavigate?: () => void
}

export function CartLineItem({ item, onNavigate }: CartLineItemProps) {
  const { setCartQuantity, removeFromCart } = useCart()
  const url = getCartItemUrl(item)
  const options = [item.colorName, item.storageGb !== null ? formatStorage(item.storageGb) : null]
    .filter((option): option is string => Boolean(option))

  return (
    <li className="flex gap-3 py-5 sm:gap-4">
      <Link
        to={url}
        onClick={onNavigate}
        tabIndex={-1}
        aria-hidden="true"
        className="flex h-20 w-16 shrink-0 items-center sm:h-24 sm:w-20 justify-center rounded-2xl bg-surface ring-1 ring-line"
      >
        <PhoneVisual
          colorHex={item.colorHex ?? '#8e8e95'}
          lensCount={getPlaceholderArt(item.productSlug).lensCount}
          className="h-[76%] shadow-none"
        />
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-ink-subtle">{item.brand}</p>
            <Link
              to={url}
              onClick={onNavigate}
              className="font-medium underline-offset-4 hover:underline"
            >
              {item.name}
            </Link>
            <p className="mt-0.5 text-sm text-ink-muted">
              {/* Each option stays on one line, e.g. "256 GB" never splits */}
              {options.map((option, index) => (
                <Fragment key={option}>
                  {/* The separator sits outside, so the line can wrap there */}
                  {index > 0 && ' · '}
                  <span className="whitespace-nowrap">{option}</span>
                </Fragment>
              ))}
            </p>
          </div>
          <button
            type="button"
            aria-label={`Remove ${item.name} from cart`}
            onClick={() => removeFromCart(item.variantId)}
            className="-mt-1 -mr-2 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-ink-subtle transition duration-300 ease-premium hover:bg-ink/5 hover:text-ink"
          >
            <Trash2 className="size-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* The price moves under the quantity when there isn't room beside it */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <QuantityStepper
            itemName={item.name}
            quantity={item.quantity}
            max={MAX_QUANTITY_PER_ITEM}
            onChange={(quantity) => setCartQuantity(item.variantId, quantity)}
          />
          <div className="ml-auto text-right">
            <p className="font-semibold">{formatPrice(item.price * item.quantity)}</p>
            {item.quantity > 1 && (
              <p className="text-xs text-ink-subtle">{formatPrice(item.price)} each</p>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}
