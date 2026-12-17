import { motion } from 'motion/react'
import { ImagePlus, Loader2, Lock, ScanLine, X } from 'lucide-react'
import type { VisualState } from '../../hooks/useVisualSearch'
import { easePremium } from '../../utils/motion'

/** The photo button inside the search field. */
export function PhotoButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Search by photo colour"
      title="Search by photo colour"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.06] hover:text-ink"
    >
      <ImagePlus className="size-[18px]" strokeWidth={1.75} />
    </button>
  )
}

/** The camera-scan button inside the search field. */
export function ScanButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Scan a phone with the camera"
      title="Scan a phone with the camera"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.06] hover:text-ink"
    >
      <ScanLine className="size-[18px]" strokeWidth={1.75} />
    </button>
  )
}

const closeness = (distance: number) => (distance < 5 ? 'Very close' : distance < 10 ? 'Close' : 'Similar')

interface PhotoCardProps {
  state: Exclude<VisualState, { status: 'idle' }>
  catalogueLoading: boolean
  catalogueError: boolean
  onRetry: () => void
  onClear: () => void
}

/** The chosen photo, the colours found in it and the closest phone colours. */
export function PhotoCard({ state, catalogueLoading, catalogueError, onRetry, onClear }: PhotoCardProps) {
  const { previewUrl } = state
  const fromCamera = state.status === 'done' && state.source === 'camera'
  const subject = state.status === 'done' ? state.palette.filter((colour) => !colour.background) : []
  const shown = state.status === 'done' ? (subject.length ? subject : state.palette) : []

  return (
    <motion.section
      aria-label="Your photo"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: easePremium }}
      className="mx-1 mb-1 rounded-2xl bg-white/55 p-3 ring-1 ring-black/[0.07] sm:mx-0"
    >
      <div className="flex gap-3">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={fromCamera ? 'What the camera scanned' : 'Your photo'}
            className="size-20 shrink-0 rounded-xl object-cover ring-1 ring-black/10"
          />
        ) : (
          <span aria-hidden="true" className="size-20 shrink-0 rounded-xl bg-black/[0.05]" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-ink">
              {state.status === 'reading'
                ? 'Finding the colours…'
                : state.status === 'error'
                  ? "Couldn't read this photo"
                  : fromCamera
                    ? 'Colours from the camera'
                    : 'Colours in your photo'}
            </p>
            <button
              type="button"
              onClick={onClear}
              aria-label="Remove photo"
              title="Remove photo"
              className="-mt-1 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-black/[0.07] hover:text-ink"
            >
              <X className="size-4" strokeWidth={2} />
            </button>
          </div>

          {state.status === 'reading' && (
            <Loader2 aria-hidden="true" className="mt-2 size-5 animate-spin text-ink-muted" />
          )}
          {state.status === 'error' && <p className="mt-1 text-sm text-ink-muted">{state.message}</p>}
          {state.status === 'done' && state.source === 'camera' && (
            <p className="mt-0.5 text-xs text-ink-muted">
              {state.phoneFound
                ? 'Phone found: colours of the phone only'
                : 'No phone recognised: colours of the middle of the view'}
            </p>
          )}
          {state.status === 'done' && (
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5" aria-label="Main colours">
              {shown.map((colour) => (
                <li key={colour.hex} className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <span
                    aria-hidden="true"
                    className="size-4 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: colour.hex }}
                  />
                  <span className="tabular-nums">{Math.round(colour.share * 100)}%</span>
                  <span className="sr-only">of the photo, colour {colour.hex}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {state.status === 'done' &&
        (catalogueLoading ? (
          <p className="mt-3 text-sm text-ink-muted">Comparing with phone colours…</p>
        ) : catalogueError ? (
          <p className="mt-3 text-sm text-ink-muted">
            Phone colours couldn't be loaded.{' '}
            <button type="button" onClick={onRetry} className="font-medium text-ink underline underline-offset-4">
              Try again
            </button>
          </p>
        ) : state.matches.length > 0 ? (
          <div className="mt-3">
            <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Closest phone colours</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {state.matches.map((match) => (
                <li
                  key={match.name}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/70 py-1 pr-3 pl-1.5 text-sm text-ink ring-1 ring-black/[0.07]"
                >
                  <span
                    aria-hidden="true"
                    className="size-4 rounded-full ring-1 ring-black/15"
                    style={{ backgroundColor: match.hex }}
                  />
                  {match.name}
                  <span className="text-xs text-ink-muted">· {closeness(match.distance)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink">
            No phone colours look like this photo.
            {state.nearest && (
              <span className="text-ink-muted">
                {' '}
                The nearest is {state.nearest.name}, but it looks quite different.
              </span>
            )}
          </p>
        ))}

      <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-muted">
        <Lock aria-hidden="true" className="mt-px size-3.5 shrink-0" strokeWidth={1.75} />
        <span>
          {fromCamera
            ? "The camera image stays on this device: it's analysed in your browser and never uploaded. It recognises that something is a phone, not which model, so matching is by colour."
            : "Your photo stays on this device: it's read in your browser and never uploaded. Matching is by colour only, so it doesn't recognise phone models."}
        </span>
      </p>
    </motion.section>
  )
}
