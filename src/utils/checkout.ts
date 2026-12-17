// Checkout form rules. They mirror the server's rules (backend/app/schemas.py)
// so customers see mistakes straight away. The server still checks
// everything again: the browser's checks are for convenience, not security.

import { indianStates } from '../config/indianStates'
import { getStatesForPin } from '../config/pinPrefixes'
import type { CartItem } from '../types/cart'
import type { CheckoutForm, OrderConflict, OrderRequest } from '../types/order'
import { ApiError } from '../services/apiClient'

export type CheckoutErrors = Partial<Record<keyof CheckoutForm, string>>

export const emptyCheckoutForm: CheckoutForm = {
  fullName: '',
  phone: '',
  email: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
}

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Accepts "98765 43210", "+91 98765-43210" or "098765 43210" as 9876543210. */
export function normalisePhone(value: string): string {
  const digits = value.replace(/[\s-]/g, '')
  if (/^\+91\d{10}$/.test(digits)) return digits.slice(3)
  if (/^0\d{10}$/.test(digits)) return digits.slice(1)
  return digits
}

export function validateCheckout(form: CheckoutForm): CheckoutErrors {
  const errors: CheckoutErrors = {}
  const name = form.fullName.trim()

  if (name.length < 2) errors.fullName = 'Enter your full name.'
  else if (name.length > 100) errors.fullName = 'Use 100 characters or fewer.'

  if (!/^[6-9]\d{9}$/.test(normalisePhone(form.phone))) {
    errors.phone = 'Enter a 10-digit Indian mobile number.'
  }

  const email = form.email.trim()
  if (email && (!EMAIL_PATTERN.test(email) || email.length > 254)) {
    errors.email = 'Enter a valid email address, or leave this empty.'
  }

  const line1 = form.addressLine1.trim()
  if (line1.length < 3) errors.addressLine1 = 'Enter your house number and street.'
  else if (line1.length > 200) errors.addressLine1 = 'Use 200 characters or fewer.'

  if (form.addressLine2.trim().length > 200) errors.addressLine2 = 'Use 200 characters or fewer.'

  const city = form.city.trim()
  if (city.length < 2) errors.city = 'Enter your town or city.'
  else if (city.length > 100) errors.city = 'Use 100 characters or fewer.'

  if (!(indianStates as readonly string[]).includes(form.state)) {
    errors.state = 'Choose your state or union territory.'
  }

  const pin = form.postalCode.trim()
  if (!/^[1-9]\d{5}$/.test(pin)) {
    errors.postalCode = 'Enter a 6-digit PIN code.'
  } else {
    // The first digits of a PIN code say which state it is in.
    const pinStates = getStatesForPin(pin)
    if (pinStates.length === 0) {
      errors.postalCode = "This isn't a PIN code in India. Please check it."
    } else if (!errors.state && !(pinStates as string[]).includes(form.state)) {
      errors.postalCode = `This PIN code is in ${pinStates.join(' or ')}, not ${form.state}.`
    }
  }

  return errors
}

/** The request body for POST /api/orders. */
export function toOrderRequest(form: CheckoutForm, items: CartItem[]): OrderRequest {
  return {
    customer: {
      fullName: form.fullName.trim(),
      phone: normalisePhone(form.phone),
      email: form.email.trim(),
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim(),
      city: form.city.trim(),
      state: form.state,
      postalCode: form.postalCode.trim(),
    },
    items: items.map((item) => ({
      variantId: item.variantId,
      quantity: item.quantity,
      unitPrice: item.price,
    })),
  }
}

/** Reads a 409 reply from the server, if the error is one. */
export function getOrderConflict(error: unknown): OrderConflict | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const detail = (error.body as { detail?: { code?: string } } | null)?.detail
  if (
    detail?.code === 'price_changed' ||
    detail?.code === 'out_of_stock' ||
    detail?.code === 'unavailable'
  ) {
    return detail as OrderConflict
  }
  return null
}
