import countriesRaw from '../../../assets/geo/countries-110m.json?raw'
import indiaStatesRaw from '../../../assets/geo/india-states-10m.json?raw'
import { borderLines, polygonsOf, type Polygon, type Position, type Ring, type Topology } from '../../../utils/topojson'
import { seededRandom, smoothstep, wrappingNoise } from './noise'

/** Colours for the globe: deep blue water, light land, warm city lights. */
export const GLOBE_COLOURS = {
  oceanPole: '#081a33',
  oceanMid: '#0e3563',
  oceanEquator: '#144a80',
  shelf: 'rgba(96, 178, 222, 0.075)',
  coastGlow: 'rgba(140, 210, 240, 0.22)',
  land: '#6b7171',
  coast: 'rgba(255, 249, 240, 0.5)',
  border: 'rgba(255, 244, 226, 0.3)',
  stateBorder: 'rgba(255, 238, 214, 0.24)',
  graticule: 'rgba(200, 225, 255, 0.045)',
  cityCore: '#FFB85C',
  cityHalo: '#FF7A2F',
}

/**
 * Natural Earth countries (bundled, public domain) painted onto
 * equirectangular canvases: x = (lon + 180) / 360 of the width,
 * y = (90 - lat) / 180 of the height. That is exactly how three.js wraps a
 * texture round a sphere, so the store beacons placed by latLngToVector sit
 * on the right coastline.
 *
 * Returns the colour map, a matching roughness map (water smoother than
 * land, so it catches a glint of sun) and a night-lights map.
 */
export interface EarthTextures {
  colour: HTMLCanvasElement
  roughness: HTMLCanvasElement
  lights: HTMLCanvasElement
}

let topologyCache: Topology | null = null
const topology = () => (topologyCache ??= JSON.parse(countriesRaw) as Topology)
let polygonsCache: Polygon[] | null = null
const landPolygons = () => (polygonsCache ??= polygonsOf(topology(), 'land'))

/**
 * Borders are drawn everywhere except across the disputed Kashmir region
 * (roughly 72-81 deg E, 32-37.5 deg N), where any single line would take a
 * side; the coastline and the store data are unaffected.
 */
const inDisputedBox = ([lon, lat]: Position) => lon > 72 && lon < 81 && lat > 32 && lat < 37.5
let bordersCache: Position[][] | null = null
const borders = () => (bordersCache ??= borderLines(topology(), 'countries'))
// India's state and union territory lines (most stores are in India): only
// the lines between two states, so the coast and country border aren't
// drawn twice.
let stateBordersCache: Position[][] | null = null
const stateBorders = () =>
  (stateBordersCache ??= borderLines(JSON.parse(indiaStatesRaw) as Topology, 'states'))

// Painting takes a moment, so a page that mounts the globe twice (React
// StrictMode, or switching 3D -> 2D -> 3D) reuses the canvases. Textures
// made from them are still disposed every time.
const cache = new Map<number, EarthTextures>()

export function paintEarth(width: number): EarthTextures {
  const cached = cache.get(width)
  if (cached) return cached
  const height = width / 2
  const scale = width / 2048
  const colour = makeCanvas(width, height)
  const context = colour.getContext('2d')
  const landMask = makeCanvas(width, height)
  const mask = landMask.getContext('2d')
  if (!context || !mask) return { colour, roughness: makeCanvas(2, 1), lights: makeCanvas(2, 1) }

  // Ocean: deep at the poles, a richer blue towards the equator.
  const ocean = context.createLinearGradient(0, 0, 0, height)
  ocean.addColorStop(0, GLOBE_COLOURS.oceanPole)
  ocean.addColorStop(0.28, GLOBE_COLOURS.oceanMid)
  ocean.addColorStop(0.5, GLOBE_COLOURS.oceanEquator)
  ocean.addColorStop(0.72, GLOBE_COLOURS.oceanMid)
  ocean.addColorStop(1, GLOBE_COLOURS.oceanPole)
  context.fillStyle = ocean
  context.fillRect(0, 0, width, height)
  // Gentle variation in the open ocean, so it isn't a flat fill.
  context.globalAlpha = 0.55
  context.drawImage(oceanToneCanvas(), 0, 0, width, height)
  context.globalAlpha = 1

  // Faint graticule every 15 degrees, under everything else.
  context.strokeStyle = GLOBE_COLOURS.graticule
  context.lineWidth = Math.max(1, scale)
  context.beginPath()
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * width
    context.moveTo(x, 0)
    context.lineTo(x, height)
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * height
    context.moveTo(0, y)
    context.lineTo(width, y)
  }
  context.stroke()

  const polygons = landPolygons()
  const trace = (target: CanvasRenderingContext2D) => (polygon: Polygon) => {
    target.beginPath()
    polygon.forEach((ring) => traceRing(target, ring, width, height))
  }

  // Shallow water: light turquoise bands just off every coast, brightest
  // at the shore.
  context.lineJoin = 'round'
  context.strokeStyle = GLOBE_COLOURS.shelf
  for (const band of [34, 20, 12, 6]) {
    context.lineWidth = band * scale
    for (const polygon of polygons) {
      trace(context)(polygon)
      context.stroke()
    }
  }
  context.strokeStyle = GLOBE_COLOURS.coastGlow
  context.lineWidth = 3 * scale
  for (const polygon of polygons) {
    trace(context)(polygon)
    context.stroke()
  }

  // Land on its own canvas first, so tone and relief stay on the land.
  mask.fillStyle = GLOBE_COLOURS.land
  for (const polygon of polygons) {
    trace(mask)(polygon)
    mask.fill('evenodd') // holes (lakes, inland seas) cut out
  }
  mask.globalCompositeOperation = 'source-atop'
  // Ice towards the poles, warm dry belts, a hint of green in the tropics.
  const latitude = mask.createLinearGradient(0, 0, 0, height)
  latitude.addColorStop(0, 'rgba(236, 242, 250, 0.62)')
  latitude.addColorStop(0.1, 'rgba(226, 234, 244, 0.22)')
  latitude.addColorStop(0.2, 'rgba(92, 120, 92, 0.18)')
  latitude.addColorStop(0.32, 'rgba(198, 164, 116, 0.24)')
  latitude.addColorStop(0.47, 'rgba(78, 116, 80, 0.26)')
  latitude.addColorStop(0.6, 'rgba(84, 118, 84, 0.18)')
  latitude.addColorStop(0.68, 'rgba(198, 164, 116, 0.2)')
  latitude.addColorStop(0.86, 'rgba(226, 234, 244, 0.2)')
  latitude.addColorStop(1, 'rgba(244, 248, 252, 0.78)')
  mask.fillStyle = latitude
  mask.fillRect(0, 0, width, height)
  // Relief: soft hill shading lit from the north-west, plus soil patches.
  mask.imageSmoothingEnabled = true
  mask.drawImage(landToneCanvas(), 0, 0, width, height)
  mask.globalCompositeOperation = 'source-over'
  context.drawImage(landMask, 0, 0)

  // Delicate country borders, then crisp coastlines on top.
  context.strokeStyle = GLOBE_COLOURS.border
  context.lineWidth = Math.max(0.8, 0.9 * scale)
  context.lineCap = 'round'
  context.beginPath()
  for (const line of borders()) traceLine(context, line, width, height)
  context.stroke()
  context.strokeStyle = GLOBE_COLOURS.stateBorder
  context.lineWidth = Math.max(0.7, 0.75 * scale)
  context.beginPath()
  for (const line of stateBorders()) traceLine(context, line, width, height)
  context.stroke()
  context.strokeStyle = GLOBE_COLOURS.coast
  context.lineWidth = Math.max(1, 1.25 * scale)
  for (const polygon of polygons) {
    trace(context)(polygon)
    context.stroke()
  }

  // Roughness (three.js reads the green channel): water 0.32 for a tight
  // sun glint, land 0.95 so coastlines never shine.
  const roughness = makeCanvas(1024, 512)
  const rough = roughness.getContext('2d')
  if (rough) {
    rough.fillStyle = 'rgb(82, 82, 82)'
    rough.fillRect(0, 0, 1024, 512)
    rough.drawImage(landMask, 0, 0, 1024, 512)
    rough.globalCompositeOperation = 'source-atop'
    rough.fillStyle = 'rgb(242, 242, 242)'
    rough.fillRect(0, 0, 1024, 512)
  }

  // Same resolution as the day map, so lights stay pinpoints up close.
  const textures = { colour, roughness, lights: paintCityLights(width) }
  cache.set(width, textures)
  return textures
}

/**
 * Relief and soil over the land (transparent elsewhere): fBm "height",
 * hill-shaded from the north-west, with a few soft light and dark patches.
 */
function landToneCanvas(): HTMLCanvasElement {
  const width = 1024
  const height = 512
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const relief = wrappingNoise(width, height, { seed: 7, octaves: 6, cellsX: 14 })
  const soil = wrappingNoise(width, height, { seed: 11, octaves: 4, cellsX: 5 })
  const image = context.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    const up = Math.max(0, y - 1) * width
    const down = Math.min(height - 1, y + 1) * width
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const left = (x + width - 1) % width
      const right = (x + 1) % width
      // Slope towards the light: positive faces the north-west sun.
      const shade = (relief[up + left] - relief[down + right]) * 9
      const tone = (soil[i] - 0.5) * 0.9
      const v = Math.max(-1, Math.min(1, shade + tone))
      const o = i * 4
      if (v > 0) {
        image.data[o] = 255
        image.data[o + 1] = 244
        image.data[o + 2] = 226
        image.data[o + 3] = Math.round(v * 70)
      } else {
        image.data[o + 3] = Math.round(-v * 90) // darker
      }
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
}

/** Slow, broad light and dark swirls for the open ocean. */
function oceanToneCanvas(): HTMLCanvasElement {
  const width = 512
  const height = 256
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const noise = wrappingNoise(width, height, { seed: 3, octaves: 4, cellsX: 4 })
  const image = context.createImageData(width, height)
  for (let i = 0; i < noise.length; i++) {
    const v = (noise[i] - 0.5) * 2
    const o = i * 4
    if (v > 0) {
      image.data[o] = 60
      image.data[o + 1] = 130
      image.data[o + 2] = 190
      image.data[o + 3] = Math.round(v * 40)
    } else {
      image.data[o + 3] = Math.round(-v * 60)
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
}

/** A border line, skipping antimeridian jumps and the disputed Kashmir box. */
function traceLine(context: CanvasRenderingContext2D, line: Position[], width: number, height: number) {
  const x = (lon: number) => ((lon + 180) / 360) * width
  const y = (lat: number) => ((90 - lat) / 180) * height
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]
    const b = line[i]
    if (Math.abs(a[0] - b[0]) > 180) continue
    if (inDisputedBox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) continue
    context.moveTo(x(a[0]), y(a[1]))
    context.lineTo(x(b[0]), y(b[1]))
  }
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

/**
 * One ring of a polygon. A ring that crosses the antimeridian is unwrapped
 * so its longitudes run on without a 360-degree jump; one that wraps all the
 * way round (like Antarctica) is closed along the nearest pole. Each is
 * drawn three times, shifted a world to each side, so pieces past an edge
 * still show.
 */
function traceRing(context: CanvasRenderingContext2D, ring: Ring, width: number, height: number) {
  if (ring.length < 3) return
  const x = (lon: number) => ((lon + 180) / 360) * width
  const y = (lat: number) => ((90 - lat) / 180) * height
  const unwrapped: [number, number][] = []
  let offset = 0
  ring.forEach(([lon, lat], i) => {
    if (i > 0) {
      const step = lon + offset - unwrapped[i - 1][0]
      if (step > 180) offset -= 360
      else if (step < -180) offset += 360
    }
    unwrapped.push([lon + offset, lat])
  })
  const first = unwrapped[0]
  const last = unwrapped[unwrapped.length - 1]
  const wrapsRound = Math.abs(last[0] - first[0]) > 180
  const poleLat = unwrapped.reduce((sum, [, lat]) => sum + lat, 0) / unwrapped.length < 0 ? -90 : 90
  for (const shift of [-360, 0, 360]) {
    unwrapped.forEach(([lon, lat], i) => {
      if (i === 0) context.moveTo(x(lon + shift), y(lat))
      else context.lineTo(x(lon + shift), y(lat))
    })
    if (wrapsRound) {
      context.lineTo(x(last[0] + shift), y(poleLat))
      context.lineTo(x(first[0] + shift), y(poleLat))
    }
    context.closePath()
  }
}

// ---------------------------------------------------------------------------
// Clouds
// ---------------------------------------------------------------------------

let cloudCache: HTMLCanvasElement | null = null

/**
 * Thin, broken procedural wisps: white, with the shape in the alpha channel
 * (at most about a third opaque, so land, borders and city lights show
 * through). Wraps left-to-right, so the drifting layer has no seam.
 */
export function paintClouds(): HTMLCanvasElement {
  if (cloudCache) return cloudCache
  const width = 1024
  const height = 512
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const base = wrappingNoise(width, height, { seed: 23, octaves: 5, cellsX: 8 })
  const detail = wrappingNoise(width, height, { seed: 41, octaves: 4, cellsX: 30 })
  const image = context.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    // Fewer clouds in the dry subtropics, a few more near the equator and
    // in the stormy mid-latitudes; thin near the poles.
    const lat = 90 - (y / height) * 180
    const belt = 0.88 + 0.12 * Math.cos((lat * Math.PI) / 30) - 0.2 * smoothstep(60, 85, Math.abs(lat))
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const v = base[i] * belt
      // Ridged detail breaks each patch into streaks and wisps.
      const ridge = 1 - Math.abs(detail[i] * 2 - 1)
      const wisp = smoothstep(0.53, 0.76, v) * smoothstep(0.4, 0.9, ridge * 0.7 + v * 0.45)
      const o = i * 4
      image.data[o] = 255
      image.data[o + 1] = 255
      image.data[o + 2] = 255
      image.data[o + 3] = Math.round(wisp * 80)
    }
  }
  context.putImageData(image, 0, 0)
  cloudCache = canvas
  return canvas
}

// ---------------------------------------------------------------------------
// Night lights
// ---------------------------------------------------------------------------

type Hub = [lat: number, lng: number, weight: number]

// Public city-centre coordinates (approximate) of large metro areas, as a
// sketch of where night lights gather. Indian metros are brightest.
const INDIA_HUBS: Hub[] = [
  [28.61, 77.21, 1], // Delhi
  [19.08, 72.88, 1], // Mumbai
  [22.57, 88.36, 0.9], // Kolkata
  [17.39, 78.49, 0.9], // Hyderabad
  [12.97, 77.59, 0.9], // Bengaluru
  [13.08, 80.27, 0.85], // Chennai
  [18.52, 73.86, 0.6], // Pune
  [23.02, 72.57, 0.6], // Ahmedabad
  [21.17, 72.83, 0.45], // Surat
  [26.91, 75.79, 0.45], // Jaipur
  [26.85, 80.95, 0.45], // Lucknow
  [21.15, 79.09, 0.35], // Nagpur
  [22.72, 75.86, 0.35], // Indore
  [23.26, 77.41, 0.3], // Bhopal
  [25.59, 85.14, 0.35], // Patna
  [30.73, 76.78, 0.3], // Chandigarh
  [9.93, 76.27, 0.35], // Kochi
  [11.02, 76.96, 0.35], // Coimbatore
  [17.69, 83.22, 0.35], // Visakhapatnam
  [16.51, 80.65, 0.3], // Vijayawada
  [9.93, 78.12, 0.25], // Madurai
  [12.3, 76.64, 0.25], // Mysuru
  [20.3, 85.82, 0.3], // Bhubaneswar
  [26.14, 91.74, 0.25], // Guwahati
  [8.52, 76.94, 0.25], // Thiruvananthapuram
  [23.81, 90.41, 0.75], // Dhaka
  [24.86, 67.01, 0.7], // Karachi
  [31.55, 74.34, 0.6], // Lahore
  [6.93, 79.86, 0.3], // Colombo
  [27.72, 85.32, 0.25], // Kathmandu
]

const WORLD_HUBS: Hub[] = [
  [35.68, 139.69, 0.9], [34.69, 135.5, 0.6], [37.57, 126.98, 0.7], [31.23, 121.47, 0.8], [39.9, 116.4, 0.75],
  [22.54, 114.06, 0.75], [23.13, 113.26, 0.6], [30.57, 104.07, 0.45], [30.59, 114.3, 0.45], [25.03, 121.57, 0.45],
  [14.6, 120.98, 0.55], [13.76, 100.5, 0.55], [-6.21, 106.85, 0.65], [1.35, 103.82, 0.45], [10.82, 106.63, 0.45],
  [21.03, 105.85, 0.35], [3.14, 101.69, 0.4], [25.2, 55.27, 0.45], [24.71, 46.68, 0.4], [35.69, 51.39, 0.5],
  [41.01, 28.98, 0.6], [30.04, 31.24, 0.65], [6.52, 3.38, 0.5], [-26.2, 28.05, 0.45], [-1.29, 36.82, 0.25],
  [55.76, 37.62, 0.65], [51.51, -0.13, 0.65], [48.86, 2.35, 0.6], [52.52, 13.4, 0.45], [40.42, -3.7, 0.45],
  [41.9, 12.5, 0.4], [50.85, 4.35, 0.4], [52.37, 4.9, 0.35], [45.46, 9.19, 0.4], [40.71, -74.01, 0.85],
  [41.88, -87.63, 0.6], [34.05, -118.24, 0.7], [29.76, -95.37, 0.5], [33.75, -84.39, 0.4], [25.76, -80.19, 0.4],
  [38.91, -77.04, 0.45], [43.65, -79.38, 0.45], [37.77, -122.42, 0.45], [19.43, -99.13, 0.7], [-23.55, -46.63, 0.75],
  [-22.91, -43.17, 0.55], [-34.6, -58.38, 0.55], [-33.45, -70.67, 0.4], [4.71, -74.07, 0.4], [-12.05, -77.04, 0.4],
  [-33.87, 151.21, 0.4], [-37.81, 144.96, 0.35],
]

// Busy corridors between metros (India's "golden quadrilateral" and more).
const CORRIDORS: [number, number, number, number][] = [
  [28.61, 77.21, 19.08, 72.88], [19.08, 72.88, 12.97, 77.59], [12.97, 77.59, 13.08, 80.27], [13.08, 80.27, 22.57, 88.36],
  [22.57, 88.36, 28.61, 77.21], [17.39, 78.49, 12.97, 77.59], [17.39, 78.49, 19.08, 72.88], [17.39, 78.49, 16.51, 80.65],
  [28.61, 77.21, 26.85, 80.95], [12.97, 77.59, 9.93, 76.27], [38.91, -77.04, 42.36, -71.06], [35.68, 139.69, 34.69, 135.5],
  [51.51, -0.13, 52.52, 13.4], [31.23, 121.47, 39.9, 116.4],
]

const lightsCache = new Map<number, HTMLCanvasElement>()

/** A soft round dot, prerendered so thousands of them draw quickly. */
function dotSprite(colour: string, size: number) {
  const canvas = makeCanvas(size, size)
  const context = canvas.getContext('2d')
  if (context) {
    const r = size / 2
    const gradient = context.createRadialGradient(r, r, 0, r, r, r)
    // A crisp core with a short falloff: a pinpoint, not a blob.
    gradient.addColorStop(0, colour)
    gradient.addColorStop(0.22, colour + 'cc')
    gradient.addColorStop(0.55, colour + '2e')
    gradient.addColorStop(1, colour + '00')
    context.fillStyle = gradient
    context.fillRect(0, 0, size, size)
  }
  return canvas
}

/**
 * City lights on black, for the night side only (the shader hides them in
 * daylight): warm amber cores in a soft orange halo round each metro, a
 * scatter of towns, lights along corridors and coasts, and all of it kept
 * on land.
 */
export function paintCityLights(width: number): HTMLCanvasElement {
  const cached = lightsCache.get(width)
  if (cached) return cached
  const height = width / 2
  const scale = width / 2048
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  context.fillStyle = '#000'
  context.fillRect(0, 0, width, height)
  const random = seededRandom(2024)
  const gauss = () => (random() + random() + random() - 1.5) / 1.5
  const core = dotSprite(GLOBE_COLOURS.cityCore, 16)
  const halo = dotSprite(GLOBE_COLOURS.cityHalo, 64)
  const px = (lng: number) => ((((lng + 180) % 360) + 360) % 360) / 360 * width
  const py = (lat: number) => ((90 - lat) / 180) * height
  const dot = (lat: number, lng: number, size: number, alpha: number) => {
    const s = size * scale
    context.globalAlpha = alpha
    context.drawImage(core, px(lng) - s / 2, py(lat) - s / 2, s, s)
  }
  context.globalCompositeOperation = 'lighter'

  const hub = ([lat, lng, weight]: Hub, boost: number) => {
    // Halo first, then a cluster of bright points.
    const h = (12 + 16 * weight) * scale * boost
    context.globalAlpha = 0.035 + 0.05 * weight
    context.drawImage(halo, px(lng) - h / 2, py(lat) - h / 2, h, h)
    const spread = 0.22 + weight * 0.45 * boost
    const count = Math.round((40 + 160 * weight) * boost)
    for (let i = 0; i < count; i++) {
      const r = Math.abs(gauss())
      dot(lat + gauss() * spread, lng + gauss() * spread, 1.1 + (1 - r) * 1.5 * weight, 0.12 + 0.3 * (1 - r))
    }
    dot(lat, lng, 1.8 + 1.1 * weight, 0.38)
  }
  INDIA_HUBS.forEach((h) => hub(h, 1))
  WORLD_HUBS.forEach((h) => hub(h, 0.85))

  // Corridors: speckles along each road and rail line.
  for (const [lat1, lng1, lat2, lng2] of CORRIDORS) {
    const steps = Math.round(Math.hypot(lat2 - lat1, lng2 - lng1) * 9)
    for (let i = 0; i < steps; i++) {
      const t = random()
      dot(lat1 + (lat2 - lat1) * t + gauss() * 0.35, lng1 + (lng2 - lng1) * t + gauss() * 0.3, 1.1 + random() * 1.1, 0.1 + random() * 0.2)
    }
  }

  // Towns: denser over South Asia, sparse elsewhere in the lived-in latitudes.
  for (let i = 0; i < 2600; i++) {
    dot(8 + random() * 24, 69 + random() * 20, 1 + random() * 1.2, 0.07 + random() * 0.2)
  }
  for (let i = 0; i < 3800; i++) {
    const lat = -38 + random() * 98
    dot(lat, -180 + random() * 360, 0.9 + random() * 1, 0.04 + random() * 0.12)
  }
  // Coasts: a faint string of lights on the shoreline.
  for (const polygon of landPolygons()) {
    const ring = polygon[0]
    for (const [lng, lat] of ring) {
      if (lat > 62 || lat < -45 || random() > 0.4) continue
      dot(lat + gauss() * 0.25, lng + gauss() * 0.25, 1 + random() * 0.9, 0.06 + random() * 0.14)
    }
  }

  // Keep the lights on land (with a slight margin for coastal cities). The
  // mask is painted one polygon at a time, like the day map: one combined
  // even-odd path would cancel out where the antimeridian copies overlap.
  const mask = makeCanvas(width, height)
  const maskContext = mask.getContext('2d')
  if (maskContext) {
    maskContext.fillStyle = '#fff'
    maskContext.strokeStyle = '#fff'
    maskContext.lineWidth = 4 * scale
    maskContext.lineJoin = 'round'
    for (const polygon of landPolygons()) {
      maskContext.beginPath()
      polygon.forEach((ring) => traceRing(maskContext, ring, width, height))
      maskContext.fill('evenodd')
      maskContext.stroke()
    }
    context.globalAlpha = 1
    context.globalCompositeOperation = 'destination-in'
    context.drawImage(mask, 0, 0)
  }
  context.globalCompositeOperation = 'source-over'
  lightsCache.set(width, canvas)
  return canvas
}

// ---------------------------------------------------------------------------
// The Moon
// ---------------------------------------------------------------------------

let moonCache: HTMLCanvasElement | null = null

/** A grey, cratered Moon: dark maria, bright highland, rimmed craters. */
export function paintMoon(): HTMLCanvasElement {
  if (moonCache) return moonCache
  const width = 512
  const height = 256
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const maria = wrappingNoise(width, height, { seed: 61, octaves: 5, cellsX: 3 })
  const grain = wrappingNoise(width, height, { seed: 62, octaves: 4, cellsX: 24 })
  const image = context.createImageData(width, height)
  for (let i = 0; i < maria.length; i++) {
    const sea = smoothstep(0.55, 0.68, maria[i])
    const v = 178 - sea * 62 + (grain[i] - 0.5) * 34
    const o = i * 4
    image.data[o] = v
    image.data[o + 1] = v * 0.99
    image.data[o + 2] = v * 0.96
    image.data[o + 3] = 255
  }
  context.putImageData(image, 0, 0)
  const random = seededRandom(1969)
  for (let i = 0; i < 140; i++) {
    const r = 1.5 + random() ** 3 * 16
    const x = random() * width
    const y = height * (0.12 + random() * 0.76)
    context.fillStyle = 'rgba(40, 40, 44, 0.28)'
    context.beginPath()
    context.ellipse(x, y, r, r, 0, 0, Math.PI * 2)
    context.fill()
    context.strokeStyle = 'rgba(235, 235, 228, 0.35)'
    context.lineWidth = Math.max(0.8, r * 0.22)
    context.beginPath()
    context.arc(x, y, r, Math.PI * 0.9, Math.PI * 1.9)
    context.stroke()
  }
  moonCache = canvas
  return canvas
}
