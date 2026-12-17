import landRaw from '../../../assets/geo/land-110m.json?raw'
import { polygonsOf, type Ring, type Topology } from '../../../utils/topojson'

/** Colours for the globe's luxury night palette. */
export const GLOBE_COLOURS = {
  oceanTop: '#151a23',
  oceanBottom: '#0b0e14',
  land: '#2c3039',
  coast: 'rgba(255, 244, 236, 0.20)',
  graticule: 'rgba(255, 255, 255, 0.05)',
}

/**
 * Paint Natural Earth land (bundled, public domain) onto an equirectangular
 * canvas: x = (lon + 180) / 360 of the width, y = (90 - lat) / 180 of the
 * height. This is exactly how three.js wraps a texture round a sphere, so
 * the store beacons placed by latLngToVector sit on the right coastline.
 */
export function paintLandTexture(width = 2048): HTMLCanvasElement {
  const height = width / 2
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return canvas

  const ocean = context.createLinearGradient(0, 0, 0, height)
  ocean.addColorStop(0, GLOBE_COLOURS.oceanTop)
  ocean.addColorStop(0.5, GLOBE_COLOURS.oceanBottom)
  ocean.addColorStop(1, GLOBE_COLOURS.oceanTop)
  context.fillStyle = ocean
  context.fillRect(0, 0, width, height)

  // Faint graticule every 15 degrees, painted under the land.
  context.strokeStyle = GLOBE_COLOURS.graticule
  context.lineWidth = Math.max(1, width / 2048)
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

  const x = (lon: number) => ((lon + 180) / 360) * width
  const y = (lat: number) => ((90 - lat) / 180) * height

  // A ring that crosses the antimeridian is unwrapped so its longitudes run
  // on without a 360-degree jump; one that wraps all the way round (like
  // Antarctica) is closed along the nearest pole. Each is drawn three times,
  // shifted a world to each side, so pieces past an edge still show.
  const traceRing = (ring: Ring) => {
    if (ring.length < 3) return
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

  const polygons = polygonsOf(JSON.parse(landRaw) as Topology, 'land')
  context.fillStyle = GLOBE_COLOURS.land
  context.strokeStyle = GLOBE_COLOURS.coast
  context.lineWidth = Math.max(1, width / 1400)
  context.lineJoin = 'round'
  for (const polygon of polygons) {
    context.beginPath()
    polygon.forEach(traceRing) // holes (lakes, inland seas) cut out by even-odd
    context.fill('evenodd')
    context.stroke()
  }
  return canvas
}
