import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import type { Facets } from '../../types/search'
import type { CatalogueFilters, PriceRangeId } from '../../utils/catalogueFilters'
import { formatStorage, priceRanges } from '../../utils/catalogueFilters'
import { FilterChip } from './FilterChip'

interface FilterPanelProps {
  filters: CatalogueFilters
  brandOptions: string[]
  storageOptions: number[]
  colourOptions: { name: string; hex: string }[]
  /** Store id -> short name. Empty while stores are loading. */
  storeOptions: Map<number, string>
  onChange: (filters: CatalogueFilters) => void
  /** Live counts from search, each against every other filter */
  facets?: Facets | null
}

/** Count for an option (matched without case), or undefined when there are no counts. */
function countOf(options: { value: string; count: number }[] | undefined, value: string | number) {
  if (!options) return undefined
  const key = String(value).toLowerCase()
  return options.find((option) => option.value.toLowerCase() === key)?.count ?? 0
}

/** Adds the value to the list if missing, or removes it if present. */
function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-b border-line py-6 first:pt-0 last:border-b-0">
      <legend className="float-left mb-4 w-full text-sm font-semibold">{title}</legend>
      <div className="clear-both flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

export function FilterPanel({
  filters,
  brandOptions,
  storageOptions,
  colourOptions,
  storeOptions,
  onChange,
  facets,
}: FilterPanelProps) {
  const hasColour = (name: string) => filters.colours.some((c) => c.toLowerCase() === name.toLowerCase())
  const toggleColour = (name: string) =>
    hasColour(name)
      ? filters.colours.filter((c) => c.toLowerCase() !== name.toLowerCase())
      : [...filters.colours, name]
  return (
    <div>
      <FilterGroup title="Availability">
        <FilterChip
          selected={filters.inStock}
          onClick={() => onChange({ ...filters, inStock: !filters.inStock })}
          count={facets?.inStock.count}
        >
          In stock
        </FilterChip>
      </FilterGroup>

      {storeOptions.size > 0 && (
        <FilterGroup title="In stock at store">
          {[...storeOptions].map(([id, label]) => (
            <FilterChip
              key={id}
              selected={filters.stores.includes(id)}
              onClick={() => onChange({ ...filters, stores: toggle(filters.stores, id) })}
            >
              <MapPin aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
              {label}
            </FilterChip>
          ))}
        </FilterGroup>
      )}

      <FilterGroup title="Brand">
        {brandOptions.map((brand) => (
          <FilterChip
            key={brand}
            selected={filters.brands.includes(brand)}
            onClick={() => onChange({ ...filters, brands: toggle(filters.brands, brand) })}
            count={countOf(facets?.brands, brand)}
          >
            {brand}
          </FilterChip>
        ))}
      </FilterGroup>

      <FilterGroup title="Price">
        {priceRanges.map((range) => (
          <FilterChip
            key={range.id}
            selected={filters.price === range.id}
            onClick={() =>
              onChange({
                ...filters,
                price: filters.price === range.id ? null : (range.id as PriceRangeId),
              })
            }
          >
            {range.label}
          </FilterChip>
        ))}
      </FilterGroup>

      {storageOptions.length > 0 && (
      <FilterGroup title="Storage">
        {storageOptions.map((size) => (
          <FilterChip
            key={size}
            selected={filters.storage.includes(size)}
            onClick={() => onChange({ ...filters, storage: toggle(filters.storage, size) })}
            count={countOf(facets?.storage, size)}
          >
            {formatStorage(size)}
          </FilterChip>
        ))}
      </FilterGroup>
      )}

      <FilterGroup title="Colour">
        {colourOptions.map((colour) => (
          <FilterChip
            key={colour.name}
            selected={hasColour(colour.name)}
            onClick={() => onChange({ ...filters, colours: toggleColour(colour.name) })}
            count={countOf(facets?.colours, colour.name)}
          >
            <span
              aria-hidden="true"
              className="size-3.5 rounded-full ring-1 ring-black/15"
              style={{ backgroundColor: colour.hex }}
            />
            {colour.name}
          </FilterChip>
        ))}
      </FilterGroup>
    </div>
  )
}
