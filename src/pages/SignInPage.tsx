import { useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { PageTitle } from '../components/PageTitle'
import { AuthCard } from '../components/account/AuthCard'
import { PasswordField } from '../components/account/PasswordField'
import { TextField } from '../components/checkout/FormField'
import { Container } from '../components/layout/Container'
import { useSession, useSignIn } from '../hooks/useAccount'
import { ApiError } from '../services/apiClient'
import { errorCode, retryMinutes, validateSignIn } from '../utils/accountForms'
import { safeNext } from '../utils/safeRedirect'

export function SignInPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const { customer } = useSession()
  const signIn = useSignIn()

  const [form, setForm] = useState({ email: '', password: '' })
  const [submitted, setSubmitted] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const problemRef = useRef<HTMLDivElement>(null)

  const errors = submitted ? validateSignIn(form) : {}

  // Already signed in (and not in the middle of signing in): go on.
  if (customer && !signIn.isPending && !signIn.isSuccess) return <Navigate to={next} replace />

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (signIn.isPending) return
    setSubmitted(true)
    setProblem(null)

    const found = validateSignIn(form)
    const firstInvalid = (['email', 'password'] as const).find((field) => found[field])
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus()
      return
    }

    signIn.mutate(
      { email: form.email.trim(), password: form.password },
      {
        onSuccess: () => navigate(next, { replace: true }),
        onError: (error) => {
          const code = errorCode(error)
          if (code === 'invalid_credentials') {
            setProblem('Email or password is incorrect.')
            setForm((current) => ({ ...current, password: '' }))
          } else if (code === 'too_many_attempts') {
            const minutes = retryMinutes(error)
            setProblem(`Too many attempts. Please try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`)
          } else if (error instanceof ApiError && error.status === 0) {
            setProblem("We couldn't reach the server. Please try again in a moment.")
          } else {
            setProblem('Something went wrong. Please try again.')
          }
          requestAnimationFrame(() => problemRef.current?.focus())
        },
      },
    )
  }

  return (
    <Container className="py-16 sm:py-24">
      <PageTitle title="Sign in" />
      <AuthCard
        title="Welcome back"
        subtitle="Sign in to see your orders and check out faster."
        footer={
          <>
            New here?{' '}
            <Link
              to={`/account/register?next=${encodeURIComponent(next)}`}
              className="font-medium text-ink underline underline-offset-4"
            >
              Create an account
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
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            autoCapitalize="none"
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            error={errors.email}
          />
          <PasswordField
            id="password"
            label="Password"
            autoComplete="current-password"
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            error={errors.password}
          />
          <button
            type="submit"
            disabled={signIn.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-medium text-canvas transition duration-300 ease-premium hover:bg-ink/85 disabled:opacity-60"
          >
            {signIn.isPending && <Loader2 className="size-4 animate-spin" />}
            {signIn.isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </AuthCard>
    </Container>
  )
}
