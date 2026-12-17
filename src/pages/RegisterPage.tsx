import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { AuthCard } from '../components/account/AuthCard'
import { PasswordField } from '../components/account/PasswordField'
import { TextField } from '../components/checkout/FormField'
import { Container } from '../components/layout/Container'
import { useRegister, useSession } from '../hooks/useAccount'
import { ApiError } from '../services/apiClient'
import {
  MIN_PASSWORD_LENGTH,
  errorCode,
  isCommonPasswordError,
  retryMinutes,
  validateRegister,
  type AccountFormErrors,
} from '../utils/accountForms'
import { safeNext } from '../utils/safeRedirect'

const FIELD_ORDER = ['fullName', 'email', 'password'] as const

export function RegisterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const { customer } = useSession()
  const registerAccount = useRegister()

  const [form, setForm] = useState({ fullName: '', email: '', password: '' })
  const [submitted, setSubmitted] = useState(false)
  // Problems only the server can spot (email already used, common password).
  const [serverErrors, setServerErrors] = useState<AccountFormErrors>({})
  const [problem, setProblem] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const problemRef = useRef<HTMLDivElement>(null)

  const errors: AccountFormErrors = { ...serverErrors, ...(submitted ? validateRegister(form) : {}) }

  if (customer && !registerAccount.isPending && !registerAccount.isSuccess) {
    return <Navigate to={next} replace />
  }

  const update = (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value
    setForm((current) => ({ ...current, [field]: value }))
    setServerErrors((current) => ({ ...current, [field]: undefined }))
  }

  const focusField = (field: (typeof FIELD_ORDER)[number]) =>
    formRef.current?.querySelector<HTMLElement>(`#${field}`)?.focus()

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (registerAccount.isPending) return
    setSubmitted(true)
    setProblem(null)

    const found = validateRegister(form)
    const firstInvalid = FIELD_ORDER.find((field) => found[field])
    if (firstInvalid) {
      focusField(firstInvalid)
      return
    }

    registerAccount.mutate(
      { fullName: form.fullName.trim(), email: form.email.trim(), password: form.password },
      {
        onSuccess: () => navigate(next, { replace: true }),
        onError: (error) => {
          const code = errorCode(error)
          if (code === 'email_taken') {
            setServerErrors({ email: 'An account with this email already exists. Sign in instead.' })
            focusField('email')
            return
          }
          if (isCommonPasswordError(error)) {
            setServerErrors({ password: 'This password is too common. Please choose another.' })
            focusField('password')
            return
          }
          if (code === 'too_many_attempts') {
            const minutes = retryMinutes(error)
            setProblem(`Too many new accounts from here. Please try again in ${minutes} minutes.`)
          } else if (error instanceof ApiError && error.status === 0) {
            setProblem("We couldn't reach the server. Please try again in a moment.")
          } else {
            setProblem('Something went wrong. Please check your details and try again.')
          }
          requestAnimationFrame(() => problemRef.current?.focus())
        },
      },
    )
  }

  return (
    <Container className="py-16 sm:py-24">
      <PageTitle title="Create an account" />
      <AuthCard
        title="Create an account"
        subtitle="Keep track of your orders and check out faster next time."
        footer={
          <>
            Already have an account?{' '}
            <Link
              to={`/account/sign-in?next=${encodeURIComponent(next)}`}
              className="font-medium text-ink underline underline-offset-4"
            >
              Sign in
            </Link>
          </>
        }
      >
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
          {problem && (
            <div
              ref={problemRef}
              tabIndex={-1}
              role="alert"
              className="flex gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-4 text-sm focus:outline-none"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-accent" />
              <p>{problem}</p>
            </div>
          )}
          <TextField
            id="fullName"
            label="Full name"
            autoComplete="name"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="words"
            value={form.fullName}
            onChange={update('fullName')}
            error={errors.fullName}
          />
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            autoCapitalize="none"
            value={form.email}
            onChange={update('email')}
            error={errors.email}
          />
          <PasswordField
            id="password"
            label="Password"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters. A short phrase works well.`}
            autoComplete="new-password"
            value={form.password}
            onChange={update('password')}
            error={errors.password}
          />
          <button
            type="submit"
            disabled={registerAccount.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85 disabled:opacity-60"
          >
            {registerAccount.isPending && <Loader2 className="size-4 animate-spin" />}
            {registerAccount.isPending ? 'Creating account…' : 'Create account'}
          </button>
        </form>
      </AuthCard>
    </Container>
  )
}
