// Fictional development samples for "effective price" views. They are not
// real offers, EMI plans or exchange values, and the page says so wherever
// they appear. The same rules live in backend/app/pricing_samples.py.

export const SAMPLE_LABEL = 'Fictional development samples, not real offers'
export const EMI_MONTHS = 12
const EMI_ROUND_TO = 10
export const EXCHANGE_FLAT = 8000
const EXCHANGE_MIN_PRICE = 8000

export type PriceView = 'price' | 'monthly' | 'exchange'

/** Sample EMI: 12 months at 0%, rounded up to the next ₹10. */
export function monthlyPrice(price: number): number {
  return Math.ceil(price / EMI_MONTHS / EMI_ROUND_TO) * EMI_ROUND_TO
}

/** The flat sample exchange applies only to phones priced above ₹8,000,
 *  so a price can never drop to ₹0 or below. */
export function exchangeApplies(price: number, categorySlug: string): boolean {
  return categorySlug === 'smartphones' && price > EXCHANGE_MIN_PRICE
}

export function priceAfterExchange(price: number, categorySlug: string): number {
  return exchangeApplies(price, categorySlug) ? price - EXCHANGE_FLAT : price
}

export function readPriceView(value: string | null): PriceView {
  return value === 'monthly' || value === 'exchange' ? value : 'price'
}
