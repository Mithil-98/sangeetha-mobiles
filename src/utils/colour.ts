// Colour maths for visual search: converting colours to the CIE Lab space
// (where distances roughly match what people see) and measuring how
// different two colours look, with the CIEDE2000 formula.

export interface Rgb {
  r: number
  g: number
  b: number
}

export interface Lab {
  l: number
  a: number
  b: number
}

export function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const value = parseInt(match[1], 16)
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 }
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const part = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase()
}

/** sRGB (0-255) to CIE Lab, D65 white. */
export function rgbToLab({ r, g, b }: Rgb): Lab {
  const linear = (channel: number) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)]
  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047
  const y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175
  const z = (lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041) / 1.08883
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116)
  const [fx, fy, fz] = [f(x), f(y), f(z)]
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

/**
 * How different two colours look (CIEDE2000). About 1 is the smallest
 * difference people notice; under about 10 looks "the same colour";
 * over about 30 looks clearly different.
 */
export function deltaE2000(first: Lab, second: Lab): number {
  const { l: l1, a: a1, b: b1 } = first
  const { l: l2, a: a2, b: b2 } = second
  const c1 = Math.hypot(a1, b1)
  const c2 = Math.hypot(a2, b2)
  const cMean = (c1 + c2) / 2
  const g = 0.5 * (1 - Math.sqrt(cMean ** 7 / (cMean ** 7 + 25 ** 7)))
  const a1p = (1 + g) * a1
  const a2p = (1 + g) * a2
  const c1p = Math.hypot(a1p, b1)
  const c2p = Math.hypot(a2p, b2)
  const hue = (a: number, b: number) => (a === 0 && b === 0 ? 0 : (toDegrees(Math.atan2(b, a)) + 360) % 360)
  const h1p = hue(a1p, b1)
  const h2p = hue(a2p, b2)

  const dL = l2 - l1
  const dC = c2p - c1p
  let dh = 0
  if (c1p * c2p !== 0) {
    dh = h2p - h1p
    if (dh > 180) dh -= 360
    else if (dh < -180) dh += 360
  }
  const dH = 2 * Math.sqrt(c1p * c2p) * Math.sin(toRadians(dh / 2))

  const lMean = (l1 + l2) / 2
  const cMeanP = (c1p + c2p) / 2
  let hMean = h1p + h2p
  if (c1p * c2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) hMean /= 2
    else hMean = h1p + h2p < 360 ? (hMean + 360) / 2 : (hMean - 360) / 2
  }
  const t =
    1 -
    0.17 * Math.cos(toRadians(hMean - 30)) +
    0.24 * Math.cos(toRadians(2 * hMean)) +
    0.32 * Math.cos(toRadians(3 * hMean + 6)) -
    0.2 * Math.cos(toRadians(4 * hMean - 63))
  const sl = 1 + (0.015 * (lMean - 50) ** 2) / Math.sqrt(20 + (lMean - 50) ** 2)
  const sc = 1 + 0.045 * cMeanP
  const sh = 1 + 0.015 * cMeanP * t
  const rt =
    -2 *
    Math.sqrt(cMeanP ** 7 / (cMeanP ** 7 + 25 ** 7)) *
    Math.sin(toRadians(60 * Math.exp(-(((hMean - 275) / 25) ** 2))))
  return Math.sqrt((dL / sl) ** 2 + (dC / sc) ** 2 + (dH / sh) ** 2 + rt * (dC / sc) * (dH / sh))
}

// ---------------------------------------------------------------------------
// The main colours of a picture
// ---------------------------------------------------------------------------

export interface PaletteColour {
  hex: string
  lab: Lab
  /** Share of the (weighted) picture, 0-1 */
  share: number
  /** Looks like the plain background around the subject */
  background: boolean
}

interface Cluster {
  weight: number
  r: number
  g: number
  b: number
  lab: Lab
}

/** Groups pixels into a few colours, largest first. */
function cluster(
  pixels: Uint8ClampedArray,
  weightOf: (index: number, rgb: Rgb) => number,
  mergeDistance: number,
): Cluster[] {
  // 1. Count pixels in small colour boxes (32 levels per channel).
  const bins = new Map<number, { weight: number; r: number; g: number; b: number }>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue // mostly transparent
    const rgb = { r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] }
    const weight = weightOf(i / 4, rgb)
    if (weight <= 0) continue
    const key = ((rgb.r >> 3) << 10) | ((rgb.g >> 3) << 5) | (rgb.b >> 3)
    const bin = bins.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 }
    bin.weight += weight
    bin.r += rgb.r * weight
    bin.g += rgb.g * weight
    bin.b += rgb.b * weight
    bins.set(key, bin)
  }
  // 2. Biggest boxes first, joining any box that looks like a colour already found.
  const clusters: Cluster[] = []
  for (const bin of [...bins.values()].sort((x, y) => y.weight - x.weight)) {
    const rgb = { r: bin.r / bin.weight, g: bin.g / bin.weight, b: bin.b / bin.weight }
    const lab = rgbToLab(rgb)
    const near = clusters.find((c) => deltaE2000(c.lab, lab) < mergeDistance)
    if (near) {
      const total = near.weight + bin.weight
      near.r = (near.r * near.weight + bin.r) / total
      near.g = (near.g * near.weight + bin.g) / total
      near.b = (near.b * near.weight + bin.b) / total
      near.weight = total
      near.lab = rgbToLab(near)
    } else {
      clusters.push({ weight: bin.weight, ...rgb, lab })
    }
  }
  return clusters.sort((x, y) => y.weight - x.weight)
}

/**
 * The main colours of a small picture (RGBA pixels, e.g. from a canvas).
 * The middle counts more than the edges, and a plain background that fills
 * most of the border counts much less, since a photo of a phone is usually
 * the phone in the middle on a background.
 */
export function extractPalette(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  { maxColours = 3, minShare = 0.08 } = {},
): PaletteColour[] {
  const isBorder = (index: number) => {
    const x = index % width
    const y = Math.floor(index / width)
    const edge = Math.max(1, Math.round(Math.min(width, height) * 0.08))
    return x < edge || y < edge || x >= width - edge || y >= height - edge
  }
  // The background: the main colour of the border, if it fills most of it.
  const border = cluster(pixels, (index) => (isBorder(index) ? 1 : 0), 10)
  const borderTotal = border.reduce((sum, c) => sum + c.weight, 0)
  const background = border[0] && border[0].weight / borderTotal >= 0.5 ? border[0].lab : null

  const clusters = cluster(
    pixels,
    (index, rgb) => {
      const x = (index % width) / width - 0.5
      const y = Math.floor(index / width) / height - 0.5
      const centre = 1 - 0.65 * Math.min(1, Math.hypot(x, y) / 0.7)
      const isBackground = background && deltaE2000(background, rgbToLab(rgb)) < 10
      return centre * (isBackground ? 0.15 : 1)
    },
    12,
  )
  const total = clusters.reduce((sum, c) => sum + c.weight, 0)
  if (total === 0) return []
  return clusters
    .map((c) => ({
      hex: rgbToHex(c),
      lab: c.lab,
      share: c.weight / total,
      background: background !== null && deltaE2000(background, c.lab) < 10,
    }))
    .filter((c) => c.share >= minShare)
    .slice(0, maxColours)
}

// ---------------------------------------------------------------------------
// Matching picture colours to the catalogue's colours
// ---------------------------------------------------------------------------

export interface ColourMatch {
  name: string
  hex: string
  /** How different it looks from the nearest picture colour (CIEDE2000) */
  distance: number
  /** Higher is better: closeness weighted by how much of the picture it is */
  score: number
}

/** Under this difference, two colours count as a match. */
export const MATCH_DISTANCE = 16
/** Matches much weaker than the best one are left out: a clear pink photo
 *  shouldn't also suggest silver just because pale colours are near grey. */
const MIN_SHARE_OF_BEST = 0.5

/** Catalogue colours that look like the picture's colours, best first. */
export function matchColours(
  palette: PaletteColour[],
  catalogue: { name: string; hex: string }[],
  { maxMatches = 4 } = {},
): ColourMatch[] {
  // A plain background isn't what the customer is looking for, unless it's all there is.
  const subject = palette.some((found) => !found.background)
    ? palette.filter((found) => !found.background)
    : palette
  const matches: ColourMatch[] = []
  for (const colour of catalogue) {
    const rgb = hexToRgb(colour.hex)
    if (!rgb) continue
    const lab = rgbToLab(rgb)
    let best: ColourMatch | null = null
    for (const found of subject) {
      const distance = deltaE2000(lab, found.lab)
      if (distance > MATCH_DISTANCE) continue
      const score = found.share * (1 - distance / MATCH_DISTANCE)
      if (!best || score > best.score) best = { name: colour.name, hex: colour.hex, distance, score }
    }
    if (best) matches.push(best)
  }
  matches.sort((x, y) => y.score - x.score)
  const best = matches[0]?.score ?? 0
  return matches.filter((match) => match.score >= best * MIN_SHARE_OF_BEST).slice(0, maxMatches)
}
