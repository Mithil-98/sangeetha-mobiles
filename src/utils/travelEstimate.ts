import { formatPrice } from './formatPrice'

/**
 * Rough, offline travel estimates from a straight-line distance (the API's
 * distance from the shopper's location or a searched PIN, worked out per
 * request and never stored). Always shown as estimates:
 *
 * - Road distance: straight line x 1.3, a common city detour factor.
 * - Drive time: about 22 km/h in town, 50 km/h beyond 15 km, plus 5 min to
 *   park.
 * - Fares: typical metro-city meter rates (auto about Rs 30 + Rs 15/km,
 *   bike taxi about Rs 20 + Rs 8/km), as a +-10% band.
 */

export interface TravelEstimate {
  roadKm: number
  driveMinutes: number
  autoFare: string
  bikeFare: string
}

const band = (value: number) => `${formatPrice(Math.round((value * 0.9) / 10) * 10)}–${formatPrice(Math.round((value * 1.1) / 10) * 10)}`

export function travelEstimate(straightKm: number): TravelEstimate {
  const roadKm = Math.max(0.5, straightKm * 1.3)
  const town = Math.min(roadKm, 15)
  const beyond = Math.max(0, roadKm - 15)
  const driveMinutes = Math.round(5 + (town / 22) * 60 + (beyond / 50) * 60)
  return {
    roadKm,
    driveMinutes,
    autoFare: band(30 + 15 * roadKm),
    bikeFare: band(20 + 8 * roadKm),
  }
}

/** "25 min", "1 h 40 min". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Long trips (another city): a fare band would mean little. */
export const FARE_LIMIT_KM = 40
