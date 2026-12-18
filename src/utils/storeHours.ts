import type { OpeningHours } from '../types/stores'

/**
 * Live "open / closes in" text from a store's weekly hours (the
 * opening_hours JSON the API already sends). Store hours are India time,
 * so "now" is worked out in Asia/Kolkata, with a fixed +05:30 fallback for
 * browsers without time zone data. Pure functions: pass `now` to test.
 */

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const DAY_NAMES: Record<(typeof DAYS)[number], string> = {
  sun: 'Sun', mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat',
}
const IST_OFFSET_MINUTES = 330

/** Day of the week (0 = Sunday) and minutes since midnight, in India. */
export function indiaClock(now: Date = new Date()): { day: number; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now)
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
    const day = DAYS.findIndex((d) => DAY_NAMES[d] === get('weekday'))
    const minutes = Number(get('hour')) * 60 + Number(get('minute'))
    if (day >= 0 && Number.isFinite(minutes)) return { day, minutes }
  } catch {
    // No time zone data: use the fixed offset below
  }
  const shifted = new Date(now.getTime() + IST_OFFSET_MINUTES * 60_000)
  return { day: shifted.getUTCDay(), minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() }
}

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** "10:00" -> "10:00 AM", "21:30" -> "9:30 PM". */
export function formatClock(time: string): string {
  const total = toMinutes(time)
  const h = Math.floor(total / 60) % 24
  const m = total % 60
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** "4h 54m", "35m", "1h". */
export function formatSpan(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${Math.max(1, m)}m`
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export interface HoursStatus {
  open: boolean
  /** e.g. "Open · closes in 4h 54m", "Closed · opens 10:00 AM", "Closed · opens Mon 10:00 AM" */
  label: string
  /** Closing within the hour, or opening within the hour */
  soon: boolean
}

/** Open or closed right now, and how long until that changes. Null when hours aren't known. */
export function hoursStatus(hours: OpeningHours | null, now: Date = new Date()): HoursStatus | null {
  if (!hours) return null
  const { day, minutes } = indiaClock(now)
  const today = hours[DAYS[day]] ?? []
  for (const [start, end] of today) {
    const from = toMinutes(start)
    const to = toMinutes(end)
    if (minutes >= from && minutes < to) {
      const left = to - minutes
      return { open: true, label: `Open · closes in ${formatSpan(left)}`, soon: left <= 60 }
    }
  }
  // Closed: the next opening today, else on a following day (within a week).
  const laterToday = today.map(([start]) => toMinutes(start)).filter((from) => from > minutes).sort((a, b) => a - b)[0]
  if (laterToday !== undefined) {
    const wait = laterToday - minutes
    const at = today.find(([start]) => toMinutes(start) === laterToday)![0]
    return { open: false, label: wait <= 60 ? `Closed · opens in ${formatSpan(wait)}` : `Closed · opens ${formatClock(at)}`, soon: wait <= 60 }
  }
  for (let ahead = 1; ahead <= 7; ahead++) {
    const key = DAYS[(day + ahead) % 7]
    const first = (hours[key] ?? []).map(([start]) => start).sort((a, b) => toMinutes(a) - toMinutes(b))[0]
    if (first) {
      const when = ahead === 1 ? formatClock(first) : `${DAY_NAMES[key]} ${formatClock(first)}`
      return { open: false, label: `Closed · opens ${ahead === 1 ? `tomorrow ${when}` : when}`, soon: false }
    }
  }
  return { open: false, label: 'Closed', soon: false }
}

/** Minutes from now until a time today (India), negative if it has passed. */
export function minutesUntil(time: string, now: Date = new Date()): number {
  return toMinutes(time) - indiaClock(now).minutes
}

/** Today's opening spans (India), as minutes since midnight. */
export function todaysSpans(hours: OpeningHours | null, now: Date = new Date()): [number, number][] {
  if (!hours) return []
  return (hours[DAYS[indiaClock(now).day]] ?? []).map(([start, end]) => [toMinutes(start), toMinutes(end)])
}
