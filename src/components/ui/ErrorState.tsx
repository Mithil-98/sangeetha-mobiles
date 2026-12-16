import { RotateCw } from 'lucide-react'

interface ErrorStateProps {
  title?: string
  message?: string
  onRetry?: () => void
}

/** Friendly message shown when data could not be loaded. */
export function ErrorState({
  title = "Something didn't load",
  message = 'Please check your connection and try again.',
  onRetry,
}: ErrorStateProps) {
  return (
    <div role="alert" className="rounded-3xl border border-line bg-surface px-6 py-14 text-center">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <p className="mt-2 text-ink-muted">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85"
        >
          <RotateCw className="size-4" />
          Try again
        </button>
      )}
    </div>
  )
}
