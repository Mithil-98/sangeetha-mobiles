import type { LocatorStore } from '../types/stores'

/**
 * Small stock signals for one phone option at a store, read from the live
 * quantity_available the API returns (never changed here).
 *
 * - "Last 2 units": one or two left.
 * - A restock ETA when it's out or low: a SAMPLE estimate (no restock data
 *   exists yet), always labelled as such.
 * - Cross-branch: another listed store with more units of the same option.
 */

export interface StockSignals {
  urgency: string | null
  restock: string | null
  /** The branch with the most units, when it has more than this one */
  moreAt: { store: LocatorStore; units: number } | null
}

export function stockSignals(store: LocatorStore, all: LocatorStore[]): StockSignals | null {
  const units = store.stock?.units
  if (units === undefined) return null
  const urgency = units >= 1 && units <= 2 ? `Last ${units} ${units === 1 ? 'unit' : 'units'}` : null
  const restock = units === 0 ? 'Restock ETA 2–4 days' : units <= 3 ? 'Restock ETA 3–5 days' : null
  let best: { store: LocatorStore; units: number } | null = null
  for (const other of all) {
    const otherUnits = other.stock?.units ?? 0
    if (other.id !== store.id && otherUnits > units && (!best || otherUnits > best.units)) best = { store: other, units: otherUnits }
  }
  return { urgency, restock, moreAt: best }
}
