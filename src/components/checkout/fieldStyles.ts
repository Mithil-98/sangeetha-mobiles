// Shared by the form fields in FormField.tsx and PasswordField.tsx.

export const controlClasses =
  'mt-2 block w-full rounded-2xl border bg-surface px-4 py-3 text-base text-ink transition duration-300 ease-premium placeholder:text-ink-subtle focus:border-ink focus:outline-none focus-visible:outline-none aria-[invalid=true]:border-accent disabled:cursor-not-allowed disabled:text-ink-subtle'

/** Links the control to its hint and error, so screen readers announce them. */
export function describedBy(id: string, hint?: string, error?: string) {
  return [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
}
