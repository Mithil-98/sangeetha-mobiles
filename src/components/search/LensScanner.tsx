import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, ScanLine, X } from 'lucide-react'
import { trapFocus } from '../../utils/focusTrap'
import { detectPhone, loadPhoneDetector, type PhoneBox } from '../../utils/phoneDetector'

export interface CapturedPixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

interface LensScannerProps {
  onClose: () => void
  /** The scanned area's pixels, a small local preview, and whether a phone was found. */
  onCapture: (pixels: CapturedPixels, previewUrl: string, phoneFound: boolean) => void
}

type Status =
  | { kind: 'starting' }
  | { kind: 'scanning' }
  | { kind: 'error'; message: string }

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return "Camera access is blocked. Allow it in your browser's site settings to scan."
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.'
  if (name === 'NotReadableError') return 'The camera is being used by another app. Close it and try again.'
  return "The camera couldn't start. Try again, or choose a photo instead."
}

// Detections in a row, each this sure, before scanning by itself.
const STEADY_FRAMES = 6
const SURE_ENOUGH = 0.5
const DETECT_EVERY_MS = 120

/** Draws part of the video onto a canvas, at most `maxSide` pixels. */
function grab(video: HTMLVideoElement, area: { x: number; y: number; width: number; height: number }, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(area.width * scale))
  canvas.height = Math.max(1, Math.round(area.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(video, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  return { canvas, context }
}

/**
 * A full-screen camera view that looks for a phone with an on-device model.
 * When a phone is held steady it scans by itself; the shutter button scans
 * at any time. Frames are analysed in the browser and never sent anywhere.
 */
export function LensScanner({ onClose, onCapture }: LensScannerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<PhoneBox | null>(null)
  const capturedRef = useRef(false)
  const [status, setStatus] = useState<Status>({ kind: 'starting' })
  // The detected phone, and where it is on screen (worked out in the loop)
  const [box, setBox] = useState<(PhoneBox & { screen: CSSProperties }) | null>(null)
  const [hint, setHint] = useState(false)
  const callbacks = useRef({ onCapture, onClose })
  useEffect(() => {
    callbacks.current = { onCapture, onClose }
  })

  const capture = () => {
    const video = videoRef.current
    if (!video || capturedRef.current || !video.videoWidth) return
    capturedRef.current = true
    const found = boxRef.current
    const { videoWidth: w, videoHeight: h } = video
    // The phone's area, trimmed a little to leave out its edges and the
    // background; with no phone found, the middle of the view.
    const area = found
      ? {
          x: found.x + found.width * 0.12,
          y: found.y + found.height * 0.12,
          width: found.width * 0.76,
          height: found.height * 0.76,
        }
      : { x: w * 0.2, y: h * 0.2, width: w * 0.6, height: h * 0.6 }
    const clamp = (a: typeof area) => {
      const x = Math.max(0, Math.min(w - 1, a.x))
      const y = Math.max(0, Math.min(h - 1, a.y))
      return { x, y, width: Math.max(1, Math.min(w - x, a.width)), height: Math.max(1, Math.min(h - y, a.height)) }
    }
    const small = grab(video, clamp(area), 96)
    const pixels = small.context.getImageData(0, 0, small.canvas.width, small.canvas.height)
    // A small preview, kept in this tab as a data: address.
    const preview = grab(video, clamp(area), 320).canvas.toDataURL('image/jpeg', 0.8)
    callbacks.current.onCapture({ data: pixels.data, width: pixels.width, height: pixels.height }, preview, !!found)
  }

  useEffect(() => {
    let stream: MediaStream | null = null
    let frame = 0
    let cancelled = false
    let steady = 0
    let lastRun = 0
    const startedAt = performance.now()

    const start = async () => {
      try {
        const [media, detector] = await Promise.all([
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
          }),
          loadPhoneDetector().catch(() => null),
        ])
        stream = media
        // Closed while the camera was starting: turn it straight off again.
        if (cancelled) return media.getTracks().forEach((track) => track.stop())
        const video = videoRef.current!
        video.srcObject = media
        await video.play()
        if (cancelled) return
        if (!detector) {
          setStatus({ kind: 'error', message: "The scanner couldn't start on this device. Try choosing a photo instead." })
          return
        }
        setStatus({ kind: 'scanning' })

        const loop = (now: number) => {
          if (cancelled) return
          frame = requestAnimationFrame(loop)
          if (now - lastRun < DETECT_EVERY_MS || video.readyState < 2 || capturedRef.current) return
          lastRun = now
          let found: PhoneBox | null
          try {
            found = detectPhone(detector, video, now)
          } catch {
            return
          }
          boxRef.current = found
          if (found) {
            // The video fills the screen and is cropped to fit: map the box onto it.
            const scale = Math.max(video.clientWidth / video.videoWidth, video.clientHeight / video.videoHeight)
            const offsetX = (video.clientWidth - video.videoWidth * scale) / 2
            const offsetY = (video.clientHeight - video.videoHeight * scale) / 2
            setBox({
              ...found,
              screen: {
                left: found.x * scale + offsetX,
                top: found.y * scale + offsetY,
                width: found.width * scale,
                height: found.height * scale,
              },
            })
          } else {
            setBox(null)
          }
          steady = found && found.score >= SURE_ENOUGH ? steady + 1 : 0
          if (!found && now - startedAt > 6000) setHint(true)
          if (steady >= STEADY_FRAMES) capture()
        }
        frame = requestAnimationFrame(loop)
      } catch (error) {
        if (!cancelled) setStatus({ kind: 'error', message: cameraError(error) })
      }
    }
    void start()

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      // Turn the camera off.
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  // Esc and Tab are handled here first, so the search panel underneath
  // neither closes nor takes the focus.
  useEffect(() => {
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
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

  const message =
    status.kind === 'starting'
      ? 'Getting the camera and scanner ready…'
      : status.kind === 'error'
        ? status.message
        : box && box.score >= SURE_ENOUGH
          ? 'Phone found. Hold still…'
          : hint
            ? "Can't see a phone yet. Try more light, or fill the frame with the phone."
            : 'Point the camera at the back of a phone'

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Scan a phone with the camera"
      className="fixed inset-0 z-[70] flex flex-col bg-black font-ui text-white"
    >
      <video
        ref={videoRef}
        muted
        playsInline
        aria-hidden="true"
        className="absolute inset-0 size-full object-cover"
      />

      {box && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute rounded-3xl border-2 transition-all duration-150 ${
            box.score >= SURE_ENOUGH ? 'border-white shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]' : 'border-white/50'
          }`}
          style={box.screen}
        >
          <span className="absolute -top-7 left-0 rounded-full bg-white/90 px-2 py-0.5 text-xs font-medium text-ink">
            Phone · {Math.round(box.score * 100)}%
          </span>
        </div>
      )}

      <div className="relative flex items-center justify-between gap-3 bg-gradient-to-b from-black/60 to-transparent p-4">
        <p className="text-base font-semibold">Scan a phone</p>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="inline-flex size-10 items-center justify-center rounded-full bg-white/15 backdrop-blur transition hover:bg-white/25"
        >
          <X className="size-5" strokeWidth={2} />
        </button>
      </div>

      <div className="relative mt-auto bg-gradient-to-t from-black/75 via-black/50 to-transparent px-5 pt-10 pb-8 text-center">
        <p aria-live="polite" className="mx-auto flex max-w-sm items-center justify-center gap-2 text-sm font-medium">
          {status.kind === 'starting' && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {message}
        </p>
        {status.kind !== 'error' && (
          <button
            type="button"
            onClick={capture}
            disabled={status.kind !== 'scanning'}
            aria-label="Scan now"
            className="mx-auto mt-5 flex size-[72px] items-center justify-center rounded-full border-4 border-white/70 bg-white text-ink transition active:scale-95 disabled:opacity-40"
          >
            <ScanLine className="size-7" strokeWidth={1.75} />
          </button>
        )}
        <p className="mx-auto mt-4 max-w-md text-xs text-white/75">
          Runs on this device: the camera image is never uploaded. It recognises that it's a phone, not which
          model, then matches by colour.
        </p>
      </div>
    </div>,
    document.body,
  )
}
