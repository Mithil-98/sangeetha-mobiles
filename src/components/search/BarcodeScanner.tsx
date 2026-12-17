import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Barcode, Loader2, X } from 'lucide-react'
import { trapFocus } from '../../utils/focusTrap'
import { createBarcodeDetector } from '../../utils/spotlight'

interface BarcodeScannerProps {
  formats: string[]
  onClose: () => void
  /** The text in the barcode or QR code, e.g. a SKU */
  onDetect: (value: string) => void
}

const SCAN_EVERY_MS = 200

/**
 * Reads a barcode or QR code with the camera, using the browser's own
 * BarcodeDetector. Frames are read on this device and never sent anywhere.
 */
export function BarcodeScanner({ formats, onClose, onDetect }: BarcodeScannerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const callbacks = useRef({ onClose, onDetect })
  useEffect(() => {
    callbacks.current = { onClose, onDetect }
  })

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: number | null = null
    let cancelled = false
    const detector = createBarcodeDetector(formats)
    const start = async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (cancelled) return media.getTracks().forEach((track) => track.stop())
        stream = media
        const video = videoRef.current
        if (!video || !detector) return
        video.srcObject = media
        await video.play()
        setReady(true)
        const scan = async () => {
          if (cancelled) return
          try {
            const found = await detector.detect(video)
            const value = found.map((code) => code.rawValue.trim()).find(Boolean)
            if (value) {
              callbacks.current.onDetect(value.slice(0, 100))
              return
            }
          } catch {
            // A frame that can't be read: try the next one
          }
          timer = window.setTimeout(scan, SCAN_EVERY_MS)
        }
        void scan()
      } catch (problem) {
        const name = problem instanceof DOMException ? problem.name : ''
        setError(
          name === 'NotAllowedError'
            ? "Camera access is blocked. Allow it in your browser's site settings to scan."
            : "The camera couldn't start. Type the code instead.",
        )
      }
    }
    void start()
    return () => {
      cancelled = true
      if (timer !== null) window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [formats])

  useEffect(() => {
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Close the scanner, not the search behind it
        event.stopPropagation()
        callbacks.current.onClose()
      } else if (event.key === 'Tab' && rootRef.current) {
        event.stopPropagation()
        trapFocus(event, rootRef.current)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Scan a barcode or QR code"
      className="fixed inset-0 z-[80] flex flex-col bg-black font-ui text-white"
    >
      <div className="flex items-center justify-between px-5 pt-5">
        <p className="inline-flex items-center gap-2 text-sm font-medium">
          <Barcode aria-hidden="true" className="size-4" /> Point at a barcode or QR code
        </p>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close scanner"
          className="inline-flex size-10 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        <video ref={videoRef} playsInline muted className="size-full object-cover" />
        <div aria-hidden="true" className="absolute h-40 w-72 max-w-[80vw] rounded-3xl ring-2 ring-white/80" />
        {!ready && !error && <Loader2 aria-hidden="true" className="absolute size-8 animate-spin" />}
        {error && <p className="absolute mx-6 rounded-2xl bg-black/70 px-4 py-3 text-center text-sm">{error}</p>}
      </div>
      <p className="px-6 py-4 text-center text-xs text-white/70">Read on this device. Nothing is uploaded.</p>
      <p aria-live="polite" className="sr-only">
        {error ?? (ready ? 'Camera on. Looking for a code.' : 'Starting the camera.')}
      </p>
    </div>,
    document.body,
  )
}
