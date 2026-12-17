// Building search page addresses: one-tap escapes from zero results, and
// a clean link for sharing a shortlist.

import type { Relaxation } from '../types/search'
import { formatStorage, priceRanges, sortOptions } from './catalogueFilters'
import { formatPrice } from './formatPrice'

/** The search page with one rule taken off (or the budget raised), keeping everything else. */
export function relaxationHref(current: URLSearchParams, relaxation: Relaxation): string {
  const params = new URLSearchParams(current)
  if (relaxation.query.trim()) params.set('q', relaxation.query.trim())
  else params.delete('q')
  for (const key of relaxation.removeParams ?? []) params.delete(key)
  return `/search?${params}`
}

export function relaxationLabel(relaxation: Relaxation): string {
  if (relaxation.kind === 'raise_budget' && relaxation.raiseTo) {
    return `Raise budget to ${relaxation.query.includes('/month') ? `${formatPrice(relaxation.raiseTo)}/month` : formatPrice(relaxation.raiseTo)}`
  }
  return `Drop ${relaxation.label}`
}

// Only these parts of the address are shared: nothing else, ever.
const SHARED_PARAMS = ['q', 'mode', 'brand', 'storage', 'colour', 'price', 'stock', 'store', 'sort', 'view'] as const

/** A clean link to this shortlist: the search, its filters, sort and the phones being compared. */
export function shortlistUrl(origin: string, current: URLSearchParams, compareSlugs: string[]): string {
  const params = new URLSearchParams()
  for (const key of SHARED_PARAMS) {
    const value = current.get(key)
    if (value) params.set(key, value)
  }
  if (compareSlugs.length) params.set('compare', compareSlugs.join(','))
  return `${origin}/search?${params}`
}

/** One line saying what the link shows. */
export function shortlistSummary(
  current: URLSearchParams,
  phoneCount: number,
  compareNames: string[],
): string {
  const parts = [`“${current.get('q') ?? ''}”: ${phoneCount} ${phoneCount === 1 ? 'phone' : 'phones'}`]
  const filters: string[] = []
  for (const key of ['brand', 'colour'] as const) filters.push(...(current.get(key)?.split(',').filter(Boolean) ?? []))
  filters.push(
    ...(current.get('storage')?.split(',').map(Number).filter((size) => size > 0).map(formatStorage) ?? []),
  )
  const price = priceRanges.find((range) => range.id === current.get('price'))
  if (price) filters.push(price.label)
  if (current.get('stock') === 'in') filters.push('In stock')
  if (filters.length) parts.push(filters.join(', '))
  const sort = sortOptions.find((option) => option.id === current.get('sort'))
  if (sort) parts.push(sort.label)
  if (compareNames.length) parts.push(`comparing ${compareNames.join(' vs ')}`)
  return parts.join(' · ')
}

export function sharedCompareSlugs(current: URLSearchParams): string[] {
  return (current.get('compare') ?? '')
    .split(',')
    .filter((slug) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
    .slice(0, 3)
}
