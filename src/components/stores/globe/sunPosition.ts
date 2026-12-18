/**
 * Where the sun is overhead right now (the subsolar point), from the clock
 * alone: no network, no location. Accurate to about a degree, which is
 * plenty for lighting a globe.
 *
 * - Latitude is the sun's declination, which swings between the tropics
 *   over the year.
 * - Longitude follows UTC: the sun is over 0 deg at about 12:00 UTC and
 *   moves 15 deg west every hour, nudged by the "equation of time" (the
 *   few minutes a sundial runs ahead of or behind the clock).
 */

const DAY_MS = 86_400_000

export interface SunPoint {
  lat: number
  lng: number
}

function dayOfYear(date: Date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0)
  return (date.getTime() - start) / DAY_MS
}

export function subsolarPoint(date: Date = new Date()): SunPoint {
  const day = dayOfYear(date)
  const declination = -23.44 * Math.cos(((2 * Math.PI) / 365) * (day + 10))
  const b = ((2 * Math.PI) / 364) * (day - 81)
  const equationOfTimeMinutes = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600
  let lng = -15 * (utcHours - 12 + equationOfTimeMinutes / 60)
  lng = ((((lng + 180) % 360) + 360) % 360) - 180
  return { lat: declination, lng }
}

/** "Demo night": the sun on the far side of the Earth from India, a little to the west, so India glows at dusk. */
export const DEMO_NIGHT_SUN: SunPoint = { lat: 8, lng: 79 - 150 }

/** Is the sun below the horizon at this place (roughly)? */
export function isNightAt(lat: number, lng: number, sun: SunPoint): boolean {
  const toRad = Math.PI / 180
  const cosAngle =
    Math.sin(lat * toRad) * Math.sin(sun.lat * toRad) +
    Math.cos(lat * toRad) * Math.cos(sun.lat * toRad) * Math.cos((lng - sun.lng) * toRad)
  return cosAngle < 0
}
