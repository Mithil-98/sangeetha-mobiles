import { useEffect, useState } from 'react'
import { barcodeFormats } from '../utils/spotlight'

/** The barcode formats this browser can scan on the device ([] when it can't; null while checking). */
export function useBarcodeSupport(): string[] | null {
  const [formats, setFormats] = useState<string[] | null>(null)
  useEffect(() => {
    let cancelled = false
    void barcodeFormats().then((found) => {
      if (!cancelled) setFormats(found)
    })
    return () => {
      cancelled = true
    }
  }, [])
  return formats
}
