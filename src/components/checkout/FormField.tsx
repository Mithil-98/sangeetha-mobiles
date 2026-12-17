import type { ComponentPropsWithoutRef, ReactNode } from 'react'

const controlClasses =
  'mt-2 block w-full rounded-2xl border bg-surface px-4 py-3 text-base text-ink transition duration-300 ease-premium placeholder:text-ink-subtle focus:border-ink focus:outline-none focus-visible:outline-none aria-[invalid=true]:border-accent disabled:cursor-not-allowed disabled:text-ink-subtle'

interface FieldShellProps {
  id: string
  label: string
  optional?: boolean
  hint?: string
  error?: string
  children: ReactNode
}

/** Label, hint and error message around one form control. */
function FieldShell({ id, label, optional, hint, error, children }: FieldShellProps) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-ink-subtle"> (optional)</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-subtle">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-accent">
          {error}
        </p>
      )}
    </div>
  )
}

/** Links the control to its hint and error, so screen readers announce them. */
function describedBy(id: string, hint?: string, error?: string) {
  return [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
}

interface TextFieldProps extends Omit<ComponentPropsWithoutRef<'input'>, 'id'> {
  id: string
  label: string
  optional?: boolean
  hint?: string
  error?: string
}

export function TextField({ id, label, optional, hint, error, className = '', ...rest }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} optional={optional} hint={hint} error={error}>
      <input
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={`${controlClasses} ${error ? 'border-accent' : 'border-line'} ${className}`}
        {...rest}
      />
    </FieldShell>
  )
}

interface SelectFieldProps extends Omit<ComponentPropsWithoutRef<'select'>, 'id'> {
  id: string
  label: string
  error?: string
  placeholder: string
  /** Plain strings, or { value, label } when the two differ. */
  options: readonly (string | SelectOption)[]
}

export interface SelectOption {
  value: string
  label: string
}

export function SelectField({ id, label, error, placeholder, options, ...rest }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error}>
      <select
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, undefined, error)}
        className={`${controlClasses} ${error ? 'border-accent' : 'border-line'} appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='16'%20height='16'%20fill='none'%20stroke='%235f5f66'%20stroke-width='2'%20stroke-linecap='round'%20stroke-linejoin='round'%3E%3Cpath%20d='m4%206%204%204%204-4'/%3E%3C/svg%3E")] bg-[length:16px] bg-[position:right_1rem_center] bg-no-repeat pr-10`}
        {...rest}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((option) => {
          const { value, label } = typeof option === 'string' ? { value: option, label: option } : option
          return (
            <option key={value} value={value}>
              {label}
            </option>
          )
        })}
      </select>
    </FieldShell>
  )
}
