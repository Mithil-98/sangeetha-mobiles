/**
 * Where to go after signing in, from the ?next= part of the address.
 * Only paths on this site are allowed, so a link like
 * /account/sign-in?next=https://evil.example can't send people elsewhere.
 */
export function safeNext(next: string | null, fallback = '/account'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return fallback
  }
  return next
}
