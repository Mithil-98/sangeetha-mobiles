import type { Product, ProductSpecs } from '../types/catalogue'

export interface SpecRow {
  label: string
  value: string
}

const num = (value: number) => value.toLocaleString('en-IN')

/** Phone specs as label/value rows. Anything missing (unverified) is simply left out. */
export function phoneSpecRows(specs: ProductSpecs, launchedInIndiaOn?: string | null): SpecRow[] {
  const rows: SpecRow[] = []
  const add = (label: string, value: string | null | undefined | false) => {
    if (value) rows.push({ label, value })
  }
  const d = specs.display ?? {}
  add('Chipset', specs.chipset)
  add(
    'Display',
    [
      d.sizeIn ? `${d.sizeIn}-inch` : null,
      d.type,
      d.resolution ? `${d.resolution} px` : null,
      d.refreshHz ? `${d.refreshHz} Hz` : null,
      d.peakBrightnessNits ? `up to ${num(d.peakBrightnessNits)} nits` : null,
    ]
      .filter(Boolean)
      .join(' · '),
  )
  add('Rear camera', specs.rearCamera)
  add('Front camera', specs.frontCamera)
  add('Battery', [specs.batteryMah ? `${num(specs.batteryMah)} mAh` : null, specs.batteryNote].filter(Boolean).join(' · '))
  add(
    'Charging',
    [
      specs.wiredChargingW ? `${specs.wiredChargingW}W wired` : null,
      specs.wirelessChargingW ? `${specs.wirelessChargingW}W wireless` : null,
    ]
      .filter(Boolean)
      .join(' · '),
  )
  add('Software', specs.os)
  add('Water and dust', specs.ipRating)
  add('Weight', specs.weightG ? `${specs.weightG} g` : null)
  add('India launch', launchedInIndiaOn ? formatLaunch(launchedInIndiaOn) : null)
  return rows
}

const ACCESSORY_LABELS: Record<string, string> = {
  outputW: 'Output',
  maxW: 'Maximum power',
  inputW: 'Input',
  ports: 'Ports',
  protocols: 'Charging standards',
  dualPortOutput: 'Both ports at once',
  modelNumber: 'Model number',
  partNumbers: 'Part numbers',
  capacityMah: 'Capacity',
  chip: 'Chip',
  anc: 'Noise cancellation',
  ancDepthDb: 'Noise cancellation depth',
  modes: 'Listening modes',
  driver: 'Drivers',
  bluetooth: 'Bluetooth',
  codecs: 'Codecs',
  batteryLifeHours: 'Battery life',
  batteryMah: 'Battery',
  quickCharge: 'Quick charge',
  ipRating: 'Water and dust',
  charging: 'Case charging',
  weightG: 'Weight',
  dimensionsMm: 'Size (mm)',
  material: 'Material',
  productLine: 'Product line',
  hardness: 'Hardness',
  packCount: 'In the box',
  alignmentKit: 'Installation',
  coating: 'Coating',
  fingerprintSensorS25Ultra: 'Fingerprint sensor (S25 Ultra)',
  currentA: 'Current',
  eMarker: 'E-marker chip',
  dataSpeed: 'Data speed',
  video: 'Video output',
  warrantyIndia: 'Warranty (India)',
  skus: 'Manufacturer codes',
  features: 'Features',
}

const HIDDEN = new Set(['type', 'notes'])

function formatAccessoryValue(key: string, value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value === 'number') {
    if (key.endsWith('W')) return `${value}W`
    if (key === 'capacityMah') return `${num(value)} mAh`
    if (key === 'ancDepthDb') return `Up to ${value} dB`
    if (key === 'currentA') return `${value}A`
    if (key === 'packCount') return `${value} protectors`
    if (key === 'weightG') return `${value} g`
    return num(value)
  }
  if (Array.isArray(value)) return value.map(String).join(' · ')
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(' · ')
  }
  return String(value)
}

/** Accessory specs (flat keys) as label/value rows, known keys first. */
export function accessorySpecRows(specs: ProductSpecs, launchedInIndiaOn?: string | null): SpecRow[] {
  const known = Object.keys(ACCESSORY_LABELS)
  const keys = Object.keys(specs)
    .filter((key) => !HIDDEN.has(key))
    .sort((a, b) => (known.indexOf(a) + 1 || 999) - (known.indexOf(b) + 1 || 999))
  const rows: SpecRow[] = []
  for (const key of keys) {
    const value = formatAccessoryValue(key, specs[key])
    if (value) rows.push({ label: ACCESSORY_LABELS[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), value })
  }
  if (launchedInIndiaOn) rows.push({ label: 'India launch', value: formatLaunch(launchedInIndiaOn) })
  return rows
}

export function isAccessory(product: Pick<Product, 'categorySlug' | 'parentCategorySlug'>): boolean {
  return product.parentCategorySlug === 'accessories' || product.categorySlug === 'accessories'
}

export function specNotes(specs: ProductSpecs | null | undefined): string[] {
  const notes = specs?.notes
  return Array.isArray(notes) ? notes.map(String) : []
}

export function formatLaunch(date: string): string {
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** "8 GB RAM · 256 GB" style label for a variant's memory. */
export function memoryLabel(ramGb: number | null | undefined, storage: string | null): string | null {
  if (ramGb && storage) return `${ramGb} GB RAM · ${storage}`
  return storage
}

/** Accessory category labels for the /accessories filter chips. */
export const ACCESSORY_TYPES: { slug: string; label: string }[] = [
  { slug: 'chargers', label: 'Chargers' },
  { slug: 'audio', label: 'Audio' },
  { slug: 'cases', label: 'Cases' },
  { slug: 'screen-protectors', label: 'Screen protectors' },
  { slug: 'power-banks', label: 'Power banks' },
  { slug: 'cables', label: 'Cables' },
]

/** How an accessory option reads: a phone it fits ("Fits iPhone 16") or a length ("1 m"). */
export function optionText(label: string): string {
  return /^\d/.test(label) ? label : `Fits ${label}`
}

/** Heading for an accessory's options: "Length" for cable lengths, else "Fits". */
export function optionLegend(labels: string[]): string {
  return labels.length && labels.every((label) => /^\d/.test(label)) ? 'Length' : 'Fits'
}
