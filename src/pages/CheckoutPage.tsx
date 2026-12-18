import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { AlertCircle, Info, Loader2, Lock } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { FreeDelivery } from '../components/cart/FreeDelivery'
import { SelectField, TextField } from '../components/checkout/FormField'
import { Container } from '../components/layout/Container'
import { PhoneVisual } from '../components/product/PhoneVisual'
import { ButtonLink } from '../components/ui/ButtonLink'
import { ProductTint } from '../components/ui/ProductTint'
import { getCitiesForState } from '../config/indianCities'
import { indianStates } from '../config/indianStates'
import { getPlaceholderArt } from '../config/placeholderArt'
import { useRefreshMyOrders, useSession } from '../hooks/useAccount'
import { useCart } from '../hooks/useCart'
import { ApiError } from '../services/apiClient'
import { placeOrder } from '../services/orderService'
import { limitCartQuantities, removeManyFromCart, updateCartPrices } from '../store/cartStore'
import type { CheckoutForm } from '../types/order'
import { formatStorage } from '../utils/catalogueFilters'
import {
  emptyCheckoutForm,
  getOrderConflict,
  toOrderRequest,
  validateCheckout,
  type CheckoutErrors,
} from '../utils/checkout'
import { formatPrice } from '../utils/formatPrice'
import { saveLastOrder } from '../utils/lastOrder'
import { pickThemeColours } from '../utils/pageTint'
import { cartItemOptions } from '../utils/cart'

// Names, streets and towns are often not dictionary words, so the browser's
// red spelling underline and phone auto-correct are switched off for them.
const NO_SPELLCHECK = { spellCheck: false, autoCorrect: 'off' } as const

// Value of the last choice in the city list, which opens a text box instead.
const OTHER_CITY = '__other__'

// Order of the fields on the page, used to focus the first mistake.
const FIELD_ORDER: (keyof CheckoutForm)[] = [
  'fullName',
  'phone',
  'email',
  'addressLine1',
  'addressLine2',
  'state',
  'city',
  'postalCode',
]

export function CheckoutPage() {
  const navigate = useNavigate()
  const { items, itemCount, mrpTotal, savings, subtotal, clearCart } = useCart()
  const [form, setForm] = useState<CheckoutForm>(emptyCheckoutForm)
  const [submitted, setSubmitted] = useState(false)
  // What is picked in the city list: a city, OTHER_CITY, or '' for nothing yet.
  const [cityChoice, setCityChoice] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const { customer } = useSession()
  const refreshMyOrders = useRefreshMyOrders()

  // Signed in: start with their name and email, once, without overwriting
  // anything already typed. (Updating state while rendering is React's
  // recommended way to react to new data like this.)
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null)
  if (customer && prefilledFor !== customer.email) {
    setPrefilledFor(customer.email)
    setForm((current) => ({
      ...current,
      fullName: current.fullName || customer.fullName,
      email: current.email || customer.email,
    }))
  }
  const noticeRef = useRef<HTMLDivElement>(null)

  // Before the first "Place order", stay quiet; afterwards, re-check as they type.
  const errors: CheckoutErrors = submitted ? validateCheckout(form) : {}

  // The page takes on the colour of the phone the customer spends most on.
  const themeColours = pickThemeColours(
    items.map((item) => ({ colorHex: item.colorHex, total: item.price * item.quantity })),
  )

  const order = useMutation({
    mutationFn: placeOrder,
    onSuccess: (placed) => {
      // Keep the same colours on the confirmation page (the cart empties next).
      const saved = { order: placed, themeColours }
      saveLastOrder(saved)
      navigate(`/order/${placed.orderNumber}`, { replace: true, state: saved })
      clearCart()
      if (customer) void refreshMyOrders()
    },
    onError: (error) => {
      const conflict = getOrderConflict(error)
      if (conflict?.code === 'price_changed') {
        updateCartPrices(conflict.items)
        setNotice('Some prices changed since you added them. Your order summary now shows the new prices. Please check it and place your order again.')
      } else if (conflict?.code === 'out_of_stock') {
        limitCartQuantities(conflict.items)
        setNotice("There isn't enough stock for some phones, so we lowered the quantities in your cart. Please check your order and try again.")
      } else if (conflict?.code === 'unavailable') {
        removeManyFromCart(conflict.variantIds)
        setNotice('Some phones are no longer available and were removed from your cart. Please check your order and try again.')
      } else if (error instanceof ApiError && error.status === 0) {
        setNotice("We couldn't reach the server. Your cart is safe. Please try again in a moment.")
      } else {
        setNotice('Something went wrong while placing your order. Please try again.')
      }
      // Move focus to the message so keyboard and screen reader users hear it.
      requestAnimationFrame(() => noticeRef.current?.focus())
    },
  })

  if (items.length === 0) {
    return (
      <Container className="py-16 sm:py-24">
        <PageTitle title="Checkout" />
        <div className="mx-auto max-w-md text-center">
          <h1 className="text-3xl font-semibold tracking-tight">Your cart is empty</h1>
          <p className="mt-3 text-ink-muted">Add a phone to your cart before checking out.</p>
          <ButtonLink to="/smartphones" className="mt-8">
            Shop smartphones
          </ButtonLink>
        </div>
      </Container>
    )
  }

  const update = (field: keyof CheckoutForm) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }))

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (order.isPending) return
    setSubmitted(true)
    setNotice(null)

    const found = validateCheckout(form)
    const firstInvalid = FIELD_ORDER.find((field) => found[field])
    if (firstInvalid) {
      const id = firstInvalid === 'city' && cityChoice === OTHER_CITY ? 'cityOther' : firstInvalid
      formRef.current?.querySelector<HTMLElement>(`#${id}`)?.focus()
      return
    }
    order.mutate(toOrderRequest(form, items))
  }

  // A new state has different cities, so the city choice starts again.
  const changeState = (event: ChangeEvent<HTMLSelectElement>) => {
    const state = event.target.value
    setForm((current) => ({ ...current, state, city: '' }))
    setCityChoice('')
  }

  const changeCityChoice = (event: ChangeEvent<HTMLSelectElement>) => {
    const choice = event.target.value
    setCityChoice(choice)
    setForm((current) => ({ ...current, city: choice === OTHER_CITY ? '' : choice }))
  }

  const cityOptions = [
    ...getCitiesForState(form.state),
    { value: OTHER_CITY, label: 'Other town or city…' },
  ]
  const typingCity = cityChoice === OTHER_CITY

  const field = (name: keyof CheckoutForm) => ({
    id: name,
    value: form[name],
    onChange: update(name),
    error: errors[name],
  })

  return (
    <Container className="py-12 sm:py-16">
      <PageTitle title="Checkout" />
      <ProductTint colours={themeColours} />

      <nav aria-label="Breadcrumb" className="text-sm text-ink-muted">
        <Link to="/cart" className="underline-offset-4 hover:text-ink hover:underline">
          ← Back to cart
        </Link>
      </nav>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Checkout</h1>

      <div className="mt-8 flex gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-ink-muted">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          This is a portfolio demo. Please use <strong className="font-semibold text-ink">made-up details</strong>,
          not your real name, phone number or address. Nothing is charged or delivered.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16 [&>*]:min-w-0">
        <form ref={formRef} noValidate onSubmit={handleSubmit} aria-describedby="checkout-demo-note">
          {notice && (
            <div
              ref={noticeRef}
              tabIndex={-1}
              role="alert"
              className="mb-8 flex gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-4 text-sm text-ink focus:outline-none"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-accent" />
              <p>{notice}</p>
            </div>
          )}

          <fieldset className="min-w-0">
            <legend className="text-lg font-semibold">Contact</legend>
            <p className="mt-2 text-sm text-ink-muted">
              {customer ? (
                <>
                  Signed in as <span className="font-medium text-ink break-all">{customer.email}</span>. This
                  order will be saved to your account.
                </>
              ) : (
                <>
                  Have an account?{' '}
                  <Link
                    to="/account/sign-in?next=%2Fcheckout"
                    className="font-medium text-ink underline underline-offset-4"
                  >
                    Sign in
                  </Link>{' '}
                  to save this order to it, or continue as a guest.
                </>
              )}
            </p>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextField
                  {...field('fullName')}
                  {...NO_SPELLCHECK}
                  label="Full name"
                  autoComplete="name"
                  autoCapitalize="words"
                />
              </div>
              <TextField
                {...field('phone')}
                label="Mobile number"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                hint="10 digits, e.g. 98765 43210"
              />
              <TextField
                {...field('email')}
                label="Email"
                optional
                type="email"
                spellCheck={false}
                autoComplete="email"
                hint="For the order confirmation"
              />
            </div>
          </fieldset>

          <fieldset className="mt-10 min-w-0">
            <legend className="text-lg font-semibold">Delivery address</legend>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextField
                  {...field('addressLine1')}
                  {...NO_SPELLCHECK}
                  autoCapitalize="words"
                  label="House number and street"
                  autoComplete="address-line1"
                />
              </div>
              <div className="sm:col-span-2">
                <TextField
                  {...field('addressLine2')}
                  {...NO_SPELLCHECK}
                  autoCapitalize="words"
                  label="Area, landmark"
                  optional
                  autoComplete="address-line2"
                />
              </div>
              <div className="sm:col-span-2">
                <SelectField
                  {...field('state')}
                  onChange={changeState}
                  label="State or union territory"
                  autoComplete="address-level1"
                  placeholder="Choose…"
                  options={indianStates}
                />
              </div>
              <div className="grid content-start gap-5">
                <SelectField
                  id="city"
                  value={cityChoice}
                  onChange={changeCityChoice}
                  error={typingCity ? undefined : errors.city && 'Choose your town or city.'}
                  label="Town or city"
                  disabled={!form.state}
                  placeholder={form.state ? 'Choose…' : 'Choose a state first'}
                  options={form.state ? cityOptions : []}
                />
                {typingCity && (
                  <TextField
                    {...field('city')}
                    {...NO_SPELLCHECK}
                    id="cityOther"
                    autoCapitalize="words"
                    label="Your town or city"
                    autoComplete="address-level2"
                    autoFocus
                  />
                )}
              </div>
              <TextField
                {...field('postalCode')}
                label="PIN code"
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
              />
            </div>
          </fieldset>

          <fieldset className="mt-10 min-w-0">
            <legend className="text-lg font-semibold">Payment</legend>
            <div className="mt-5 rounded-2xl border border-ink bg-surface p-4">
              <p className="font-medium">Pay on delivery</p>
              <p id="checkout-demo-note" className="mt-1 text-sm text-ink-muted">
                Online payment arrives in a later version. In this demo, nothing is charged.
              </p>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={order.isPending}
            className="mt-10 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85 disabled:opacity-60 lg:hidden"
          >
            {order.isPending ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
            {order.isPending ? 'Placing order…' : `Place order · ${formatPrice(subtotal)}`}
          </button>
        </form>

        <aside
          aria-labelledby="checkout-summary-heading"
          className="h-fit rounded-3xl border border-line bg-surface p-6 max-lg:order-first lg:sticky lg:top-24"
        >
          <h2 id="checkout-summary-heading" className="font-semibold">
            Order summary
          </h2>

          <ul className="mt-5 divide-y divide-line border-y border-line">
            {items.map((item) => (
              <li key={item.variantId} className="flex gap-3 py-4">
                <span className="flex h-16 w-12 shrink-0 items-center justify-center rounded-xl bg-canvas">
                  <PhoneVisual
                    colorHex={item.colorHex ?? '#8e8e95'}
                    lensCount={getPlaceholderArt(item.productSlug).lensCount}
            kind={getPlaceholderArt(item.productSlug).kind}
                    className="h-[76%] shadow-none"
                  />
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-ink-muted">
                    {cartItemOptions(item, formatStorage).join(' · ')}
                  </p>
                  <p className="text-ink-muted">Qty {item.quantity}</p>
                </div>
                <p className="shrink-0 text-sm font-medium">{formatPrice(item.price * item.quantity)}</p>
              </li>
            ))}
          </ul>

          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-muted">
                MRP ({itemCount} {itemCount === 1 ? 'item' : 'items'})
              </dt>
              <dd>{formatPrice(mrpTotal)}</dd>
            </div>
            {savings > 0 && (
              <div className="flex justify-between">
                <dt className="text-ink-muted">Discount</dt>
                <dd className="text-success">−{formatPrice(savings)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-ink-muted">Delivery</dt>
              <dd>
                <FreeDelivery />
              </dd>
            </div>
            <div className="flex justify-between border-t border-line pt-4 text-base font-semibold">
              <dt>Total</dt>
              <dd>{formatPrice(subtotal)}</dd>
            </div>
          </dl>

          <button
            type="button"
            disabled={order.isPending}
            onClick={() => formRef.current?.requestSubmit()}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85 disabled:opacity-60 max-lg:hidden"
          >
            {order.isPending ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
            {order.isPending ? 'Placing order…' : 'Place order'}
          </button>
          <p className="mt-3 text-center text-xs text-ink-subtle">
            Prices are confirmed by our server when you place the order.
          </p>
        </aside>
      </div>
    </Container>
  )
}
