import { useState } from 'react'
import type { ProductVariant } from '../types/catalogue'
import {
  closestAvailable,
  colourKey,
  initialVariant,
  storageOptionsFor,
  swatchesOf,
  variantForColourKeepingStorage,
} from '../utils/searchCard'

/**
 * The option (colour × storage) a product card is showing, shared by the
 * search result cards and the /smartphones cards.
 *
 * - Colours are one swatch each, whatever their case ("Pink" and "pink").
 * - A card starts on the cheapest option in stock (or `preferred`, e.g. an
 *   exact SKU search), so it never opens on a sold-out option when one can
 *   be bought.
 * - If the shopper picks a sold-out option, it is shown honestly, with the
 *   closest option in stock offered as `alternative` (one tap to switch).
 * - When the options change (filters), a choice that no longer fits is
 *   dropped and the card starts again from the best option.
 */
export function useVariantSwatches(options: ProductVariant[], preferred?: ProductVariant) {
  const [chosenId, setChosenId] = useState<number | null>(null)
  const swatches = swatchesOf(options)
  const chosen = options.find((variant) => variant.id === chosenId) ?? preferred ?? initialVariant(options)
  const alternative = chosen ? closestAvailable(options, chosen) : undefined
  const storageOptions = chosen ? storageOptionsFor(options, colourKey(chosen.colorName)) : []

  const chooseColour = (key: string) => {
    const next = variantForColourKeepingStorage(options, key, chosen?.storageGb)
    if (next) setChosenId(next.id)
  }
  const chooseStorage = (size: number) => {
    const next = options.find((v) => colourKey(v.colorName) === colourKey(chosen?.colorName) && v.storageGb === size)
    if (next) setChosenId(next.id)
  }
  const chooseVariant = (variant: ProductVariant) => setChosenId(variant.id)

  return { swatches, chosen, alternative, storageOptions, chooseColour, chooseStorage, chooseVariant }
}
