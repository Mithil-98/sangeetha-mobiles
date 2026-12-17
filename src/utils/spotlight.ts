// Helpers for the Spotlight search panel: slash commands, ghost typeahead
// and barcode support. No React here (components live in .tsx files).

import { searchDevTools } from '../config/devTools'

export interface SlashCommand {
  id: 'compare' | 'wishlist' | 'xray'
  label: string
  description: string
  href?: string
}

/** Typed after "/" in the search box. No "/store": there is no store locator. */
export const SLASH_COMMANDS: SlashCommand[] = [
  { id: 'compare', label: '/compare', description: 'Open the phones you chose to compare', href: '/compare' },
  { id: 'wishlist', label: '/wishlist', description: 'Open your wishlist', href: '/wishlist' },
  ...(searchDevTools
    ? [{ id: 'xray', label: '/xray', description: 'Dev only: show how results are ranked' } as SlashCommand]
    : []),
]

export function matchingCommands(typed: string): SlashCommand[] {
  const text = typed.trim().toLowerCase()
  if (!text.startsWith('/')) return []
  return SLASH_COMMANDS.filter((command) => command.label.startsWith(text.split(/\s/)[0]))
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
