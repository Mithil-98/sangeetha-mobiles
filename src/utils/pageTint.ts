// Picks and softens product colours for the checkout and order pages, so the
// page takes on the colour of what the customer is buying.

const HEX_PATTERN = /^#[0-9a-f]{6}$/i

export interface TintLine {
  colorHex: string | null
  /** What the customer pays for this line; the biggest line leads the theme. */
  total: number
}

/**
 * Up to three distinct colours, starting with the line the customer spends
 * the most on (the "hero" of the order).
 */
export function pickThemeColours(lines: TintLine[]): string[] {
  const sorted = [...lines].sort((a, b) => b.total - a.total)
  const colours: string[] = []
  for (const line of sorted) {
    const hex = line.colorHex?.toLowerCase()
    if (hex && HEX_PATTERN.test(hex) && !colours.includes(hex)) colours.push(hex)
  }
  return colours.slice(0, 3)
}

/** A colour as OKLCH: lightness 0–1, chroma (how colourful), hue in degrees. */
interface Oklch {
  l: number
  c: number
  h: number
}

/** Converts #rrggbb to OKLCH, a colour space where lightness looks even. */
function toOklch(hex: string): Oklch {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617973 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 }
}

// Below this chroma a colour is a grey (black, white, silver...).
const NEUTRAL_CHROMA = 0.008

const round = (value: number) => +value.toFixed(4)

/**
 * A soft page background in the hue of the product colour. Lightness is the
 * same for every colour, so a deep blue phone and a pale pink one both give
 * a clear pastel, and text keeps the same strong contrast on all of them.
 * Greys and blacks stay almost neutral instead of turning the page dull.
 */
export function tintedCanvas(hex: string): string {
  const { c, h } = toOklch(hex)
  const chroma = c < NEUTRAL_CHROMA ? c * 0.5 : Math.min(Math.max(c * 0.5, 0.016), 0.04)
  return `oklch(0.958 ${round(chroma)} ${round(h)})`
}

/**
 * A soft glow of the colour, a little deeper than the background. Greys and
 * blacks get only a faint haze, so they never look like a smudge.
 */
export function tintGlow(hex: string, emphasis = 0): string {
  const { c, h } = toOklch(hex)
  if (c < NEUTRAL_CHROMA) return `oklch(0.9 ${round(c)} ${round(h)} / ${0.22 + emphasis})`
  const chroma = Math.min(Math.max(c * 0.8, 0.035), 0.09)
  return `oklch(0.86 ${round(chroma)} ${round(h)} / ${0.45 + emphasis})`
}

/** The glow layers for up to three colours, most important first. */
export function tintGlowLayers([main, second, third]: string[]): string[] {
  if (!main) return []
  return [
    // Centred a little below the top and faded out before reaching it,
    // so there is no hard edge under the header.
    `radial-gradient(55% 30% at 50% 26%, ${tintGlow(main, 0.1)}, transparent 70%)`,
    ...(second ? [`radial-gradient(45% 40% at 100% 30%, ${tintGlow(second)}, transparent 70%)`] : []),
    ...(third ? [`radial-gradient(45% 40% at 0% 70%, ${tintGlow(third)}, transparent 70%)`] : []),
  ]
}

export function isThemeColour(value: unknown): value is string {
  return typeof value === 'string' && HEX_PATTERN.test(value)
}
