// Visual search by colour: finds the main colours of a photo on this device
// and the catalogue colours that look like them. The photo is never uploaded.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchProducts } from '../services/catalogueService'
import type { Product, ProductVariant } from '../types/catalogue'
import {
  deltaE2000,
  extractPalette,
  hexToRgb,
  matchColours,
  rgbToLab,
  type ColourMatch,
  type PaletteColour,
} from '../utils/colour'
import { getColourFilterOptions } from '../utils/catalogueFilters'
import { ImageReadError, readImagePixels } from '../utils/readImage'

export interface VisualMatchProduct {
  product: Product
  variants: ProductVariant[]
  score: number
}

export type VisualState =
  | { status: 'idle' }
  | { status: 'reading'; previewUrl: string }
  | {
      status: 'done'
      previewUrl: string
      /** "photo": a chosen picture. "camera": a camera scan. */
      source: 'photo' | 'camera'
      /** Camera scans: whether the on-device model found a phone in view */
      phoneFound?: boolean
      palette: PaletteColour[]
      matches: ColourMatch[]
      products: VisualMatchProduct[]
      /** When nothing matched: the catalogue colour that comes closest */
      nearest: { name: string; hex: string } | null
    }
  | { status: 'error'; previewUrl: string | null; message: string }

const MESSAGES: Record<ImageReadError['reason'], string> = {
  'not-image': "That file isn't a photo. Choose a JPG, PNG, WebP or HEIC image.",
  'too-big': 'That photo is too large. Choose one under 25 MB.',
  unreadable: "This browser can't open that photo. Try a JPG or PNG.",
}

/** Phones with a variant in a matched colour, best colour match first. */
function productsForMatches(products: Product[], matches: ColourMatch[]): VisualMatchProduct[] {
  const scoreOf = new Map(matches.map((match) => [match.name, match.score]))
  return products
    .map((product) => {
      const variants = product.variants.filter((variant) => scoreOf.has(variant.colorName ?? ''))
      const score = Math.max(0, ...variants.map((variant) => scoreOf.get(variant.colorName ?? '') ?? 0))
      return { product, variants, score }
    })
    .filter((entry) => entry.variants.length > 0)
    .sort((x, y) => y.score - x.score)
}

export function useVisualSearch() {
  const [state, setState] = useState<VisualState>({ status: 'idle' })
  const active = state.status !== 'idle'
  // The catalogue's colours come from the phones on sale (loaded only when needed).
  const catalogue = useQuery({
    queryKey: ['products', 'smartphones'],
    queryFn: ({ signal }) => fetchProducts('smartphones', signal),
    enabled: active,
  })
  const previewRef = useRef<string | null>(null)
  const runRef = useRef(0)

  const setPreview = (url: string | null) => {
    if (previewRef.current && previewRef.current !== url) URL.revokeObjectURL(previewRef.current)
    previewRef.current = url
  }

  const clear = useCallback(() => {
    runRef.current++
    setPreview(null)
    setState({ status: 'idle' })
  }, [])

  const analyse = useCallback(async (file: File) => {
    const run = ++runRef.current
    // A local preview: blob: addresses only exist inside this browser tab.
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null
    setPreview(previewUrl)
    if (!previewUrl) {
      setState({ status: 'error', previewUrl: null, message: MESSAGES['not-image'] })
      return
    }
    setState({ status: 'reading', previewUrl })
    try {
      const { data, width, height } = await readImagePixels(file)
      if (run !== runRef.current) return
      const palette = extractPalette(data, width, height)
      setState({ status: 'done', previewUrl, source: 'photo', palette, matches: [], products: [], nearest: null })
    } catch (error) {
      if (run !== runRef.current) return
      const reason = error instanceof ImageReadError ? error.reason : 'unreadable'
      setState({ status: 'error', previewUrl, message: MESSAGES[reason] })
    }
  }, [])

  /** A camera scan: pixels already read (the phone's area, if one was found). */
  const analysePixels = useCallback(
    (pixels: { data: Uint8ClampedArray; width: number; height: number }, previewUrl: string, phoneFound: boolean) => {
      runRef.current++
      setPreview(previewUrl)
      const palette = extractPalette(pixels.data, pixels.width, pixels.height)
      setState({
        status: 'done',
        previewUrl,
        source: 'camera',
        phoneFound,
        palette,
        matches: [],
        products: [],
        nearest: null,
      })
    },
    [],
  )

  // Free the preview when search closes.
  useEffect(() => () => setPreview(null), [])

  // Matching needs both the photo's colours and the catalogue.
  let result = state
  if (state.status === 'done' && catalogue.data) {
    const colours = getColourFilterOptions(catalogue.data)
    const matches = matchColours(state.palette, colours)
    let nearest: { name: string; hex: string } | null = null
    if (matches.length === 0 && state.palette.length > 0) {
      let best = Infinity
      for (const colour of colours) {
        const rgb = hexToRgb(colour.hex)
        if (!rgb) continue
        const distance = Math.min(...state.palette.map((found) => deltaE2000(found.lab, rgbToLab(rgb))))
        if (distance < best) {
          best = distance
          nearest = colour
        }
      }
    }
    result = { ...state, matches, products: productsForMatches(catalogue.data, matches), nearest }
  }

  return {
    state: result,
    active,
    catalogueLoading: active && catalogue.isPending,
    catalogueError: active && catalogue.isError,
    retryCatalogue: () => catalogue.refetch(),
    analyse,
    analysePixels,
    clear,
  }
}
