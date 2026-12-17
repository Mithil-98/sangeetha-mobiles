import type { ReactNode } from 'react'
import { Info } from 'lucide-react'

interface AuthCardProps {
  title: string
  subtitle: string
  children: ReactNode
  footer: ReactNode
}

/** The centred card used by the sign-in and create-account pages. */
export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <div className="mx-auto w-full max-w-md">
      <h1 className="text-center text-4xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="mt-3 text-center text-ink-muted text-balance">{subtitle}</p>

      <div className="mt-10 rounded-3xl border border-line bg-surface p-6 sm:p-8">{children}</div>

      <div className="mt-6 text-center text-sm text-ink-muted">{footer}</div>

      <div className="mt-8 flex gap-3 rounded-2xl border border-line p-4 text-xs text-ink-muted">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          Portfolio demo: please use a <strong className="font-semibold text-ink">made-up email</strong> and a
          password you don't use anywhere else.
        </p>
      </div>
    </div>
  )
}
