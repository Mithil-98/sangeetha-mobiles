/**
 * SAMPLE DEV METADATA for the fictional DEV- stores only: what each branch
 * offers and the nearest transit stop. Made up for the portfolio demo, not
 * real Sangeetha Mobiles information, and always shown labelled "sample".
 * Kept in the frontend so the database (and its migrations and seeds) is
 * untouched. Real stores get nothing from here.
 */

export type Capability = 'demo' | 'exchange' | '5g' | 'service'

export const CAPABILITY_LABELS: Record<Capability, string> = {
  demo: 'Demo unit',
  exchange: 'Exchange desk',
  '5g': '5G zone',
  service: 'Service drop-off',
}

export interface SampleStoreExtras {
  capabilities: Capability[]
  /** e.g. "Metro · ~600 m" */
  transit: string
}

const EXTRAS: Record<string, SampleStoreExtras> = {
  'DEV-HYD-001': { capabilities: ['demo', 'exchange', '5g', 'service'], transit: 'Metro · ~600 m' },
  'DEV-BLR-001': { capabilities: ['demo', '5g'], transit: 'Metro · ~1 km' },
  'DEV-CHN-001': { capabilities: ['exchange', 'service'], transit: 'Suburban rail · ~800 m' },
}

/** Sample extras for a DEV- store; null for any other store. */
export function sampleExtrasFor(storeCode: string): SampleStoreExtras | null {
  if (!storeCode.startsWith('DEV-')) return null
  return EXTRAS[storeCode.toUpperCase()] ?? null
}
