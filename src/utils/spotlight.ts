// Helpers for the Spotlight search panel: slash commands, ghost typeahead
// and barcode support. No React here (components live in .tsx files).

import { searchDevTools } from '../config/devTools'

export interface SlashCommand {
  id: 'compare' | 'wishlist' | 'xray' | 'store' | 'stock' | 'globe' | '2d'
  label: string
  description: string
  href?: string
}

/** Typed after "/" in the search box. "/store hyderabad" searches the stores for "hyderabad". */
export const SLASH_COMMANDS: SlashCommand[] = [
  { id: 'store', label: '/store', description: 'Find a store and check live stock', href: '/stores' },
  { id: 'stock', label: '/stock', description: 'Live stock at stores in a city: /stock hyderabad', href: '/stores' },
  { id: 'compare', label: '/compare', description: 'Open the phones you chose to compare', href: '/compare' },
  { id: 'globe', label: '/globe', description: 'Store locator on the 3D globe', href: '/stores' },
  { id: '2d', label: '/2d', description: 'Store locator as a plain list (no 3D)', href: '/stores?view=2d' },
  { id: 'wishlist', label: '/wishlist', description: 'Open your wishlist', href: '/wishlist' },
  ...(searchDevTools
    ? [{ id: 'xray', label: '/xray', description: 'Dev only: show how results are ranked' } as SlashCommand]
    : []),
]

// Other spellings that run a command
const ALIASES: Record<string, SlashCommand['id']> = { '/stores': 'store', '/list': '2d', '/3d': 'globe' }

export function matchingCommands(typed: string): SlashCommand[] {
  const text = typed.trim().toLowerCase()
  if (!text.startsWith('/')) return []
  const word = text.split(/\s/)[0]
  const alias = ALIASES[word]
  if (alias) return SLASH_COMMANDS.filter((command) => command.id === alias)
  return SLASH_COMMANDS.filter((command) => command.label.startsWith(word))
}

/** Where a command goes, with any words after it: "/store hyderabad" -> "/stores?q=hyderabad". */
export function commandHref(command: SlashCommand, typed: string): string {
  const rest = typed.trim().split(/\s+/).slice(1).join(' ').slice(0, 100)
  if ((command.id === 'store' || command.id === 'stock') && rest) return `/stores?q=${encodeURIComponent(rest)}`
  return command.href ?? '/'
}

/**
 * Ghost typeahead: the rest of the first candidate that starts with what
 * was typed (ignoring case), keeping the typed letters as they are.
 * "gala" + ["Galaxy S25 Ultra"] -> "galaxy S25 Ultra".
 */
export function ghostCompletion(typed: string, candidates: string[]): string | null {
  if (typed.trim().length < 2 || typed !== typed.trimStart() || typed.startsWith('/')) return null
  const lower = typed.toLowerCase()
  for (const candidate of candidates) {
    if (candidate.length > typed.length && candidate.toLowerCase().startsWith(lower)) {
      return typed + candidate.slice(typed.length)
    }
  }
  return null
}

const XRAY_KEY = 'sangeetha-mobiles.search-xray.v1'

export function readXray(): boolean {
  if (!searchDevTools) return false
  try {
    return window.sessionStorage.getItem(XRAY_KEY) === '1'
  } catch {
    return false
  }
}

export function saveXray(on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(XRAY_KEY, '1')
    else window.sessionStorage.removeItem(XRAY_KEY)
  } catch {
    // Storage blocked: X-ray lasts until the panel closes
  }
}

// ---------------------------------------------------------------------------
// Barcode / QR scanning with the browser's own BarcodeDetector (on device)
// ---------------------------------------------------------------------------

export interface DetectedBarcode {
  rawValue: string
}

export interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>
}

interface BarcodeDetectorClass {
  new (options?: { formats: string[] }): BarcodeDetectorLike
  getSupportedFormats: () => Promise<string[]>
}

const detectorClass = () => (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector

/** The formats this browser can read, or none when barcode scanning isn't available. */
export async function barcodeFormats(): Promise<string[]> {
  const Detector = detectorClass()
  if (!window.isSecureContext || !Detector || !navigator.mediaDevices?.getUserMedia) return []
  try {
    return await Detector.getSupportedFormats()
  } catch {
    return []
  }
}

export function createBarcodeDetector(formats: string[]): BarcodeDetectorLike | null {
  const Detector = detectorClass()
  return Detector ? new Detector({ formats }) : null
}
