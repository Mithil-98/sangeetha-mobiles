// Pure helpers for the store locator (no React).

import type { LocatorStore, OpeningHours, StockLevel } from '../types/stores'

export const STOCK_STYLES: Record<StockLevel, { dot: string; text: string; label: string }> = {
  in: { dot: 'bg-[#208356]', text: 'text-[#208356]', label: 'In stock' },
  low: { dot: 'bg-[#A86400]', text: 'text-[#A86400]', label: 'Low stock' },
  out: { dot: 'bg-ink-subtle', text: 'text-ink-subtle', label: 'Out of stock' },
}

export function stockText(stock: { units: number; level: StockLevel }): string {
  if (stock.level === 'out') return 'Out of stock'
  if (stock.level === 'low') return `Only ${stock.units} left`
  return `${stock.units} in stock`
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString('en-IN')} km`
}

export function fullAddress(store: LocatorStore): string {
  return [store.addressLine1, store.addressLine2, store.area, store.city, store.state, store.postalCode]
    .filter(Boolean)
    .join(', ')
}

/** Google Maps directions. A plain link: no API key, nothing loaded from Google here. */
export function directionsUrl(store: LocatorStore): string {
  const destination =
    store.latitude !== null && store.longitude !== null
      ? `${store.latitude},${store.longitude}`
      : fullAddress(store)
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
}

const DAYS: [keyof OpeningHours, string][] = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday'],
]

/** "10:00 – 21:00" per day, grouped when every day is the same. */
export function hoursLines(hours: OpeningHours): { label: string; value: string }[] {
  const text = (day: keyof OpeningHours) => {
    const spans = hours[day]
    if (!Array.isArray(spans)) return 'Not known'
    return spans.length ? spans.map(([opens, closes]) => `${opens} – ${closes}`).join(', ') : 'Closed'
  }
  const values = DAYS.map(([day]) => text(day))
  if (values.every((value) => value === values[0])) return [{ label: 'Every day', value: values[0] }]
  return DAYS.map(([, label], index) => ({ label, value: values[index] }))
}

/** Store counts per city, for the city chips. */
export function cityCounts(stores: LocatorStore[]): { city: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const store of stores) counts.set(store.city, (counts.get(store.city) ?? 0) + 1)
  return [...counts].map(([city, count]) => ({ city, count })).sort((a, b) => a.city.localeCompare(b.city))
}

export function storeKey(store: Pick<LocatorStore, 'storeCode'>): string {
  return store.storeCode.toLowerCase()
}

export const SKU_PATTERN = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/
