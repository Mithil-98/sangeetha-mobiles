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

/** Relative luminance (0 = black, 1 = white), as used for contrast ratios. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * How much of the product colour to mix into the page background. Dark
 * colours get less, so text keeps strong contrast on the tinted page.
 */
export function tintStrength(hex: string): number {
  return isDarkColour(hex) ? 6 : 14
}

/** Near-black colours (black, obsidian, jetblack...) look grey when mixed in. */
export function isDarkColour(hex: string): boolean {
  return luminance(hex) < 0.08
}

/**
 * How strong a soft glow of the colour should be. Dark colours stay faint,
 * so they read as a gentle shade rather than a grey smudge.
 */
export function glowStrength(hex: string, emphasis = 0): number {
  return isDarkColour(hex) ? 7 : 24 + emphasis
}

/** A soft page background made from the product colour. */
export function tintedCanvas(hex: string): string {
  return `color-mix(in oklab, ${hex} ${tintStrength(hex)}%, #f7f7f5)`
}

export function isThemeColour(value: unknown): value is string {
  return typeof value === 'string' && HEX_PATTERN.test(value)
}
