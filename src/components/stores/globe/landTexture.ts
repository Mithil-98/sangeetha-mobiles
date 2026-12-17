import landRaw from '../../../assets/geo/land-110m.json?raw'
import { polygonsOf, type Polygon, type Ring, type Topology } from '../../../utils/topojson'
import { smoothstep, wrappingNoise } from './noise'

/** Colours for the globe: a deep, muted night palette. */
export const GLOBE_COLOURS = {
  oceanPole: '#0c1420',
  oceanEquator: '#0a1a2b',
  shelf: 'rgba(86, 140, 170, 0.07)',
  land: '#3a3f46',
  coast: 'rgba(255, 246, 238, 0.22)',
  graticule: 'rgba(255, 255, 255, 0.035)',
}

/**
 * Natural Earth land (bundled, public domain) painted onto equirectangular
 * canvases: x = (lon + 180) / 360 of the width, y = (90 - lat) / 180 of the
 * height. That is exactly how three.js wraps a texture round a sphere, so
 * the store beacons placed by latLngToVector sit on the right coastline.
 *
 * Returns the colour map and a matching roughness map (oceans smoother than
 * land, so the sun leaves a soft glint on the water).
 */
export interface EarthTextures {
  colour: HTMLCanvasElement
  roughness: HTMLCanvasElement
}

let polygonsCache: Polygon[] | null = null
const landPolygons = () => (polygonsCache ??= polygonsOf(JSON.parse(landRaw) as Topology, 'land'))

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
  if (!context || !mask) return { colour, roughness: makeCanvas(2, 1) }

  // Ocean: a little lighter towards the equator.
  const ocean = context.createLinearGradient(0, 0, 0, height)
  ocean.addColorStop(0, GLOBE_COLOURS.oceanPole)
  ocean.addColorStop(0.5, GLOBE_COLOURS.oceanEquator)
  ocean.addColorStop(1, GLOBE_COLOURS.oceanPole)
  context.fillStyle = ocean
  context.fillRect(0, 0, width, height)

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

  // Shallow water: soft light bands just off every coast.
  context.strokeStyle = GLOBE_COLOURS.shelf
  context.lineJoin = 'round'
  for (const band of [30, 18, 10, 5]) {
    context.lineWidth = band * scale
    for (const polygon of polygons) {
      trace(context)(polygon)
      context.stroke()
    }
  }

  // Land on its own canvas first, so tone and texture stay on the land.
  mask.fillStyle = GLOBE_COLOURS.land
  for (const polygon of polygons) {
    trace(mask)(polygon)
    mask.fill('evenodd') // holes (lakes, inland seas) cut out
  }
  mask.globalCompositeOperation = 'source-atop'
  // Cooler, paler land towards the poles; a hint of warmth in the dry belts.
  const latitude = mask.createLinearGradient(0, 0, 0, height)
  latitude.addColorStop(0, 'rgba(225, 232, 242, 0.30)')
  latitude.addColorStop(0.12, 'rgba(225, 232, 242, 0.10)')
  latitude.addColorStop(0.3, 'rgba(176, 146, 108, 0.10)')
  latitude.addColorStop(0.5, 'rgba(70, 96, 74, 0.10)')
  latitude.addColorStop(0.68, 'rgba(176, 146, 108, 0.08)')
  latitude.addColorStop(0.88, 'rgba(225, 232, 242, 0.10)')
  latitude.addColorStop(1, 'rgba(235, 240, 248, 0.40)')
  mask.fillStyle = latitude
  mask.fillRect(0, 0, width, height)
  // Natural variation: lighter and darker patches, like relief and soil.
  mask.globalAlpha = 0.9
  mask.imageSmoothingEnabled = true
  mask.drawImage(landToneCanvas(), 0, 0, width, height)
  mask.globalAlpha = 1
  mask.globalCompositeOperation = 'source-over'
  context.drawImage(landMask, 0, 0)

  // Crisp coastlines on top.
  context.strokeStyle = GLOBE_COLOURS.coast
  context.lineWidth = Math.max(1, 1.4 * scale)
  for (const polygon of polygons) {
    trace(context)(polygon)
    context.stroke()
  }

  // Roughness (three.js reads the green channel): water 0.55, land 0.95.
  const roughness = makeCanvas(1024, 512)
  const rough = roughness.getContext('2d')
  if (rough) {
    rough.fillStyle = 'rgb(140, 140, 140)'
    rough.fillRect(0, 0, 1024, 512)
    rough.drawImage(landMask, 0, 0, 1024, 512)
    rough.globalCompositeOperation = 'source-atop'
    rough.fillStyle = 'rgb(242, 242, 242)'
    rough.fillRect(0, 0, 1024, 512)
  }

  const textures = { colour, roughness }
  cache.set(width, textures)
  return textures
}

/** Light and dark patches to lay over the land (transparent elsewhere). */
function landToneCanvas(): HTMLCanvasElement {
  const width = 512
  const height = 256
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const noise = wrappingNoise(width, height, { seed: 7, octaves: 5, cellsX: 6 })
  const image = context.createImageData(width, height)
  for (let i = 0; i < noise.length; i++) {
    const v = noise[i]
    const o = i * 4
    if (v > 0.5) {
      // lighter, faintly warm
      image.data[o] = 255
      image.data[o + 1] = 238
      image.data[o + 2] = 218
      image.data[o + 3] = Math.round(smoothstep(0.5, 0.8, v) * 46)
    } else {
      image.data[o + 3] = Math.round(smoothstep(0.5, 0.2, v) * 70) // darker
    }
  }
  context.putImageData(image, 0, 0)
  return canvas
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
 * Soft procedural clouds: white, with the shape in the alpha channel.
 * Wraps left-to-right, so the drifting layer has no seam.
 */
export function paintClouds(): HTMLCanvasElement {
  if (cloudCache) return cloudCache
  const width = 1024
  const height = 512
  const canvas = makeCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const base = wrappingNoise(width, height, { seed: 23, octaves: 6, cellsX: 9 })
  const image = context.createImageData(width, height)
  for (let y = 0; y < height; y++) {
    // Fewer clouds in the dry subtropics, a few more near the equator and
    // in the stormy mid-latitudes; thin near the poles.
    const lat = 90 - (y / height) * 180
    const belt = 0.88 + 0.12 * Math.cos((lat * Math.PI) / 30) - 0.18 * smoothstep(60, 85, Math.abs(lat))
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const v = base[i] * belt
      const o = i * 4
      image.data[o] = 255
      image.data[o + 1] = 255
      image.data[o + 2] = 255
      image.data[o + 3] = Math.round(smoothstep(0.52, 0.78, v) * 200)
    }
  }
  context.putImageData(image, 0, 0)
  cloudCache = canvas
  return canvas
}
