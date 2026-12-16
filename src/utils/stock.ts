export type StockStatus = 'in-stock' | 'low' | 'out'

/** How many units count as "only a few left". */
const LOW_STOCK_THRESHOLD = 3

export function getStockStatus(available: number): StockStatus {
  if (available <= 0) return 'out'
  if (available <= LOW_STOCK_THRESHOLD) return 'low'
  return 'in-stock'
}

export function describeStock(available: number): string {
  const status = getStockStatus(available)
  if (status === 'out') return 'Out of stock'
  if (status === 'low') return `Only ${available} left`
  return 'In stock'
}
