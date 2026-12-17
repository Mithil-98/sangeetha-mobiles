/**
 * Plain-number geometry for the 3D store globe, kept free of three.js so it
 * can be checked on its own.
 *
 * Positions match three.js SphereGeometry and an equirectangular texture
 * (longitude -180 at the left edge, north at the top): with
 * phi = (lon + 180) degrees and theta = (90 - lat) degrees, a vertex is
 * x = -cos(phi) sin(theta), y = cos(theta), z = sin(phi) sin(theta).
 * Longitude 0 faces +x, east is -z, north is +y, so pins sit exactly on
 * the land painted beneath them and nothing is mirrored.
 */

export type Vec3 = [number, number, number]

const RAD = Math.PI / 180

export function latLngToVector(lat: number, lng: number, radius = 1): Vec3 {
  const phi = (lng + 180) * RAD
  const theta = (90 - lat) * RAD
  return [-radius * Math.cos(phi) * Math.sin(theta), radius * Math.cos(theta), radius * Math.sin(phi) * Math.sin(theta)]
}

export function vectorToLatLng([x, y, z]: Vec3): { lat: number; lng: number } {
  const length = Math.hypot(x, y, z) || 1
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, y / length))) / RAD
  let lng = Math.atan2(z, -x) / RAD - 180
  if (lng < -180) lng += 360
  return { lat, lng }
}

export const normalize = ([x, y, z]: Vec3): Vec3 => {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Angle between two directions, in radians. */
export function angleBetween(a: Vec3, b: Vec3): number {
  return Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b)))))
}

/** Spherical interpolation between two directions (unit length result). */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const from = normalize(a)
  const to = normalize(b)
  const angle = angleBetween(from, to)
  if (angle < 1e-6) return from
  if (Math.PI - angle < 1e-4) {
    // Opposite points: any great circle works; go over the north side.
    const mid = normalize([-(from[2] || 0.0001), 1, from[0]])
    return t < 0.5 ? slerp(from, mid, t * 2) : slerp(mid, to, (t - 0.5) * 2)
  }
  const sin = Math.sin(angle)
  const wa = Math.sin((1 - t) * angle) / sin
  const wb = Math.sin(t * angle) / sin
  return [from[0] * wa + to[0] * wb, from[1] * wa + to[1] * wb, from[2] * wa + to[2] * wb]
}

/**
 * Points along a great-circle arc that lifts off the surface like a
 * parabola: highest in the middle, in proportion to how far apart the
 * ends are, so it never dips into the Earth.
 */
export function arcPoints(a: Vec3, b: Vec3, segments = 64, surface = 1.004): Vec3[] {
  const lift = Math.min(0.6, 0.1 + angleBetween(a, b) * 0.5)
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments
    const radius = surface + lift * 4 * t * (1 - t)
    const [x, y, z] = slerp(a, b, t)
    return [x * radius, y * radius, z * radius] as Vec3
  })
}

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** Slow start, long glide, slow landing: for the big space-to-store moves. */
export const easeInOutQuint = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2)
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3

export interface ClusterInput {
  key: string
  lat: number
  lng: number
}

export interface Cluster<T extends ClusterInput> {
  key: string
  members: T[]
  lat: number
  lng: number
}

/**
 * Group points closer than `thresholdDeg` (of arc) to a cluster's first
 * point. Greedy and stable: the order of `points` decides the seeds, so the
 * same input always clusters the same way.
 */
export function clusterPoints<T extends ClusterInput>(points: T[], thresholdDeg: number): Cluster<T>[] {
  const threshold = thresholdDeg * RAD
  const clusters: { seed: Vec3; members: T[] }[] = []
  for (const point of points) {
    const at = latLngToVector(point.lat, point.lng)
    const home = clusters.find((cluster) => angleBetween(cluster.seed, at) <= threshold)
    if (home) home.members.push(point)
    else clusters.push({ seed: at, members: [point] })
  }
  return clusters.map(({ members }) => {
    const sum = members.reduce<Vec3>((acc, m) => {
      const v = latLngToVector(m.lat, m.lng)
      return [acc[0] + v[0], acc[1] + v[1], acc[2] + v[2]]
    }, [0, 0, 0])
    const centre = vectorToLatLng(sum)
    return {
      key: members.length === 1 ? members[0].key : `cluster:${members.map((m) => m.key).join('+')}`,
      members,
      lat: centre.lat,
      lng: centre.lng,
    }
  })
}
