// Checks for the sign-in and create-account forms. They match the server's
// rules (backend/app/schemas.py), which make the final decision.

import { ApiError } from '../services/apiClient'

export const MIN_PASSWORD_LENGTH = 8
export const MAX_PASSWORD_LENGTH = 128

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export interface AccountFormErrors {
  fullName?: string
  email?: string
  password?: string
}

export function checkEmail(email: string): string | undefined {
  const value = email.trim()
  if (!value) return 'Enter your email address.'
  if (!EMAIL_PATTERN.test(value) || value.length > 254) return 'Enter a valid email address.'
}

export function validateSignIn(form: { email: string; password: string }): AccountFormErrors {
  const errors: AccountFormErrors = {}
  const email = checkEmail(form.email)
  if (email) errors.email = email
  if (!form.password) errors.password = 'Enter your password.'
  return errors
}

export function validateRegister(form: { fullName: string; email: string; password: string }): AccountFormErrors {
  const errors: AccountFormErrors = {}
  const name = form.fullName.trim()
  if (name.length < 2) errors.fullName = 'Enter your name.'
  else if (name.length > 100) errors.fullName = 'Use 100 characters or fewer.'

  const email = checkEmail(form.email)
  if (email) errors.email = email

  const password = form.password
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`
  } else if (!password.trim()) {
    errors.password = "A password can't be only spaces."
  } else {
    const lower = password.toLowerCase()
    const emailValue = form.email.trim().toLowerCase()
    if (emailValue && (lower === emailValue || lower === emailValue.split('@')[0])) {
      errors.password = "Don't use your email address as your password."
    }
  }
  return errors
}

/** The "code" in an error reply from the account endpoints, if any. */
export function errorCode(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined
  const detail = (error.body as { detail?: unknown } | null)?.detail
  if (detail && typeof detail === 'object' && 'code' in detail) {
    return String((detail as { code: unknown }).code)
  }
}

/** Minutes to wait after too many attempts (from the Retry-After reply). */
export function retryMinutes(error: unknown): number {
  const detail = error instanceof ApiError ? (error.body as { detail?: { retryAfter?: unknown } } | null)?.detail : null
  const seconds = typeof detail?.retryAfter === 'number' ? detail.retryAfter : 900
  return Math.max(1, Math.ceil(seconds / 60))
}

/** True if the server rejected the password as too common. */
export function isCommonPasswordError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 422 && JSON.stringify(error.body).includes('too common')
}
