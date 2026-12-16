import { Minus, Plus } from 'lucide-react'

interface QuantityStepperProps {
  /** Used in the screen reader labels, e.g. "Quantity of iPhone 17 Pro" */
  itemName: string
  quantity: number
  max: number
  onChange: (quantity: number) => void
}

const buttonClasses =
  'flex size-9 items-center justify-center rounded-full transition duration-300 ease-premium hover:bg-ink/5 disabled:pointer-events-none disabled:opacity-30'

/** − 1 + control. Removing a line is a separate "Remove" button. */
export function QuantityStepper({ itemName, quantity, max, onChange }: QuantityStepperProps) {
  return (
    <div
      role="group"
      aria-label={`Quantity of ${itemName}`}
      className="inline-flex items-center rounded-full border border-line bg-surface"
    >
      <button
        type="button"
        aria-label={`Decrease quantity of ${itemName}`}
        disabled={quantity <= 1}
        onClick={() => onChange(quantity - 1)}
        className={buttonClasses}
      >
        <Minus className="size-3.5" />
      </button>
      <span aria-live="polite" className="w-7 text-center text-sm font-medium tabular-nums">
        {quantity}
      </span>
      <button
        type="button"
        aria-label={`Increase quantity of ${itemName}`}
        disabled={quantity >= max}
        onClick={() => onChange(quantity + 1)}
        className={buttonClasses}
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  )
}
