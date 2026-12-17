import { useState, type ComponentPropsWithoutRef } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { FieldShell } from '../checkout/FormField'
import { controlClasses, describedBy } from '../checkout/fieldStyles'

interface PasswordFieldProps extends Omit<ComponentPropsWithoutRef<'input'>, 'id' | 'type'> {
  id: string
  label: string
  hint?: string
  error?: string
  /** "current-password" to sign in, "new-password" when creating one. */
  autoComplete: 'current-password' | 'new-password'
}

/** A password box with a button to show what was typed (handy on phones). */
export function PasswordField({ id, label, hint, error, ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={`${controlClasses} ${error ? 'border-accent' : 'border-line'} pr-14`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((shown) => !shown)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute right-2 bottom-1 inline-flex size-10 items-center justify-center rounded-full text-ink-muted transition duration-300 ease-premium hover:bg-ink/5 hover:text-ink"
        >
          {visible ? <EyeOff className="size-5" strokeWidth={1.75} /> : <Eye className="size-5" strokeWidth={1.75} />}
        </button>
      </div>
    </FieldShell>
  )
}
