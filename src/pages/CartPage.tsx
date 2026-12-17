import { ShoppingBag } from 'lucide-react'
import { PageTitle } from '../components/PageTitle'
import { CartLineItem } from '../components/cart/CartLineItem'
import { CartSummary } from '../components/cart/CartSummary'
import { Container } from '../components/layout/Container'
import { ButtonLink } from '../components/ui/ButtonLink'
import { useCart } from '../hooks/useCart'

export function CartPage() {
  const { items, itemCount, mrpTotal, savings, subtotal } = useCart()

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Cart" />

      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Your cart</h1>

      {items.length === 0 ? (
        <div className="mt-12 flex flex-col items-center rounded-3xl border border-line bg-surface px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-canvas ring-1 ring-line">
            <ShoppingBag className="size-6 text-ink-muted" strokeWidth={1.5} />
          </span>
          <h2 className="mt-5 text-lg font-semibold">Your cart is empty</h2>
          <p className="mt-1 text-sm text-ink-muted">Find a phone you love and add it here.</p>
          <ButtonLink to="/smartphones" className="mt-6">
            Shop smartphones
          </ButtonLink>
        </div>
      ) : (
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16 [&>*]:min-w-0">
          <section aria-label="Items in your cart">
            <ul className="divide-y divide-line border-y border-line">
              {items.map((item) => (
                <CartLineItem key={item.variantId} item={item} />
              ))}
            </ul>
          </section>

          <section
            aria-labelledby="summary-heading"
            className="h-fit rounded-3xl border border-line bg-surface p-6 lg:sticky lg:top-24"
          >
            <h2 id="summary-heading" className="mb-5 font-semibold">
              Order summary
            </h2>
            <CartSummary
              itemCount={itemCount}
              mrpTotal={mrpTotal}
              savings={savings}
              subtotal={subtotal}
            />
          </section>
        </div>
      )}
    </Container>
  )
}
