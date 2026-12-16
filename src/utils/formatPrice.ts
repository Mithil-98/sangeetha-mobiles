const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

/** Formats a rupee amount the Indian way: 74900 -> "₹74,900", 112900 -> "₹1,12,900". */
export function formatPrice(amount: number): string {
  return inrFormatter.format(amount)
}
