// Settings for the temporary CSS phone illustrations. This is presentation
// only, not catalogue data, so it stays in the frontend until real product
// images and 3D models replace the illustrations.

interface PlaceholderArt {
  lensCount: 2 | 3
  /** Colour shown on product cards when no colour filter is active */
  featuredColour?: string
}

const artBySlug: Record<string, PlaceholderArt> = {
  'apple-iphone-16': { lensCount: 2, featuredColour: 'Pink' },
  'apple-iphone-16-pro': { lensCount: 3, featuredColour: 'Desert Titanium' },
  'apple-iphone-15': { lensCount: 2, featuredColour: 'Blue' },
}

export function getPlaceholderArt(slug: string): PlaceholderArt {
  return artBySlug[slug] ?? { lensCount: 2 }
}
