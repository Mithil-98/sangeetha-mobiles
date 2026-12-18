// Settings for the temporary CSS phone illustrations. This is presentation
// only, not catalogue data, so it stays in the frontend until real product
// images and 3D models replace the illustrations.

/** Accessory drawings; phones have no kind. */
export type AccessoryKind = 'charger' | 'earbuds' | 'case' | 'screen-protector' | 'power-bank' | 'cable'

interface PlaceholderArt {
  lensCount: 2 | 3
  /** Set for accessories: which drawing to use instead of a phone */
  kind?: AccessoryKind
  /** Colour shown on product cards when no colour filter is active */
  featuredColour?: string
}

const artBySlug: Record<string, PlaceholderArt> = {
  'apple-iphone-16': { lensCount: 2, featuredColour: 'Pink' },
  'apple-iphone-16-pro': { lensCount: 3, featuredColour: 'Desert Titanium' },
  'apple-iphone-15': { lensCount: 2, featuredColour: 'Blue' },
  'apple-iphone-17-pro': { lensCount: 3, featuredColour: 'Cosmic Orange' },
  'apple-iphone-17-pro-max': { lensCount: 3, featuredColour: 'Deep Blue' },
  'samsung-galaxy-s25-ultra': { lensCount: 3, featuredColour: 'Titanium Silverblue' },
  'samsung-galaxy-z-fold7': { lensCount: 3, featuredColour: 'Blue Shadow' },
  'google-pixel-10-pro': { lensCount: 3, featuredColour: 'Obsidian' },
  'oneplus-13': { lensCount: 3, featuredColour: 'Midnight Ocean' },
  'xiaomi-15-ultra': { lensCount: 3, featuredColour: 'Silver Chrome' },
  // Budget and mid-range phones (seed 004)
  'samsung-galaxy-m15-5g': { lensCount: 3 },
  'redmi-note-14-5g': { lensCount: 3 },
  'cmf-phone-1': { lensCount: 2 },
  'nothing-phone-3a': { lensCount: 3 },
  'oneplus-nord-4': { lensCount: 2 },
  'samsung-galaxy-a55-5g': { lensCount: 3 },
  'iqoo-z9s-pro-5g': { lensCount: 2 },
  'oneplus-13r': { lensCount: 3 },
  'google-pixel-9a': { lensCount: 2 },
  'vivo-v50-5g': { lensCount: 2 },
  // Accessories (seed 005)
  'apple-20w-usb-c-power-adapter': { lensCount: 2, kind: 'charger' },
  'samsung-45w-power-adapter': { lensCount: 2, kind: 'charger' },
  'oneplus-100w-supervooc-power-adapter': { lensCount: 2, kind: 'charger' },
  'apple-airpods-pro-2': { lensCount: 2, kind: 'earbuds' },
  'nothing-ear-a': { lensCount: 2, kind: 'earbuds' },
  'oneplus-buds-3': { lensCount: 2, kind: 'earbuds' },
  'spigen-ultra-hybrid-case': { lensCount: 3, kind: 'case' },
  'tempered-glass-screen-protector-2-pack': { lensCount: 2, kind: 'screen-protector' },
  'anker-20000mah-power-bank': { lensCount: 2, kind: 'power-bank' },
  'usb-c-to-usb-c-100w-braided-cable': { lensCount: 2, kind: 'cable' },
}

export function getPlaceholderArt(slug: string): PlaceholderArt {
  return artBySlug[slug] ?? { lensCount: 2 }
}
