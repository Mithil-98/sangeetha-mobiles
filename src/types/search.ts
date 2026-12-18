// Shapes for search. They mirror backend/app/schemas.py.

import type { Product } from './catalogue'

export interface ProductSuggestion {
  slug: string
  brand: string
  name: string
  categorySlug: string
  /** Lowest price of the variants on sale, and that variant's MRP. */
  fromPrice: number
  fromMrp: number
  /** Colour hex codes (at most 5) and how many colours there are in all. */
  colours: string[]
  colourCount: number
  storageOptions: number[]
  /** Cities of the stores that have at least one of these in stock. */
  storeCities: string[]
}

export interface BrandSuggestion {
  name: string
  /** Phones of this brand */
  productCount: number
  /** Accessories of this brand */
  accessoryCount?: number
}

export interface CategorySuggestion {
  slug: string
  name: string
  productCount: number
}

/** One part of a smart search the store understood, shown as a chip:
 *  "Samsung", "Under ₹1,30,000", "256 GB", "Black", "In stock"... */
export interface UnderstoodPart {
  kind: 'brand' | 'price' | 'storage' | 'colour' | 'stock' | 'store' | 'sort' | 'combo' | 'exchange'
  label: string
  /** The search with this part taken out, to undo it. */
  without: string
}

/** When a search found nothing: drop this part to find `count` phones. */
export interface Relaxation {
  label: string
  query: string
  count: number
  /** "drop" one rule, or "raise_budget" to the smallest budget that finds something */
  kind?: 'drop' | 'raise_budget'
  dimension?: string | null
  /** Page-address filters to take off as well, e.g. ["colour"] */
  removeParams?: string[]
  raiseTo?: number | null
}

export interface SynonymHit {
  typed: string
  /** Empty when a filler word was dropped */
  became: string
}

export interface FacetOption {
  value: string
  label: string
  count: number
}

export interface Facets {
  brands: FacetOption[]
  storage: FacetOption[]
  colours: FacetOption[]
  inStock: { count: number; total: number }
}

/** Dev-only: how one result was ranked. */
export interface Xray {
  tsvectorScore: number
  trgmScore: number
  synonymHit: boolean
  skuBoost: number
  nameMatch: number
  totalScore: number
}

export interface MatchInfo {
  /** Why it matched, e.g. "Exact SKU match: DEV-…" */
  tags: string[]
  relaxed: boolean
  matchedSku?: string | null
  xray?: Xray | null
}

export interface InstantAnswer {
  id: string
  title: string
  body: string
  /** Says plainly that the text is a development placeholder */
  placeholder: string
  links: { label: string; href: string }[]
}

export interface ComboItem {
  slug: string
  brand: string
  name: string
  sku: string
  colorName: string | null
  colorHex: string | null
  storageGb: number | null
  price: number
  mrp: number
}

export interface Combo {
  items: ComboItem[]
  total: number
  remaining: number
  savings: number
}

export interface UpgradeFrom {
  slug: string
  brand: string
  name: string
  fromPrice: number
  maxStorageGb: number | null
  colourCount: number
}

export interface EffectivePrice {
  basis: 'monthly' | 'exchange'
  amount: number
  label: string
}

export interface PopularSearch {
  query: string
  count: number
}

/** Only when nothing matched: ways to widen the search, and the closest
 *  phones (from real stock) with a plain reason for showing them. */
interface NoResultsHelp<P> {
  relaxations?: Relaxation[]
  recommendedReason?: string | null
  recommended?: P[]
}

interface SmartSearchFields {
  understood?: UnderstoodPart[]
  /** What search can't do yet, e.g. "Camera ranking isn't available yet." */
  note?: string | null
  // Search v2 (all optional)
  originalQuery?: string | null
  /** How search read the words, e.g. "cheapest samsung" for "sasta samsung" */
  normalizedQuery?: string | null
  synonyms?: SynonymHit[]
  searchMode?: 'smart' | 'strict'
  special?: 'upgrade' | 'combo' | null
  instantAnswers?: InstantAnswer[]
  combos?: Combo[]
  comboSize?: number | null
  comboBudget?: number | null
  upgradeFrom?: UpgradeFrom | null
  effectivePrice?: EffectivePrice | null
  effectivePriceRules?: Record<string, unknown>
}

export interface SearchSuggestions extends SmartSearchFields, NoResultsHelp<ProductSuggestion> {
  query: string
  /** Set when nothing matched as typed and these results are for a spelling
   *  correction instead, e.g. "Samsung" for "samsng". */
  correctedQuery?: string | null
  products: ProductSuggestion[]
  brands: BrandSuggestion[]
  categories: CategorySuggestion[]
}

/** The full results page: every matching product, best match first. */
export interface SearchResults extends SmartSearchFields, NoResultsHelp<Product> {
  query: string
  correctedQuery?: string | null
  /** When a price limit left nothing: the lowest price that matches the rest. */
  priceHint?: number | null
  products: Product[]
  /** Counts for each filter option, against every other filter */
  facets?: Facets | null
  /** How many phones match the search and the page's filters */
  filteredCount?: number
  /** By product slug */
  matchInfo?: Record<string, MatchInfo>
  /** Smart mode: phones that miss one rule, with why they're shown */
  relaxedMatches?: { product: Product; tags: string[] }[]
  searchEventId?: number | null
  /** Dev-only, with X-ray on */
  queryTimeMs?: number | null
}
