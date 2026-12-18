import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  ShaderMaterial,
  Vector3,
} from 'three'
import { latLngToVector } from '../../../utils/globeMath'
import { seededRandom, smoothstep } from './noise'

/**
 * Ambient air traffic: a small fleet of tiny planes cruising great-circle
 * routes just above the clouds, each with a faint contrail. Purely
 * decorative (routes are a sketch between approximate public city-centre
 * coordinates, not real flights), deliberately smaller and quieter than the
 * store beacons, and faded out as the camera dives towards a store.
 *
 * One instanced mesh draws every plane and one line buffer every trail, so
 * the whole fleet costs two draw calls.
 */

type City = [lat: number, lng: number]

const CITIES: Record<string, City> = {
  hyderabad: [17.39, 78.49],
  bengaluru: [12.97, 77.59],
  chennai: [13.08, 80.27],
  mumbai: [19.08, 72.88],
  delhi: [28.61, 77.21],
  kolkata: [22.57, 88.36],
  dubai: [25.2, 55.27],
  singapore: [1.35, 103.82],
  london: [51.51, -0.13],
  tokyo: [35.68, 139.69],
  sydney: [-33.87, 151.21],
  newYork: [40.71, -74.01],
  frankfurt: [50.11, 8.68],
  hongKong: [22.32, 114.17],
  losAngeles: [34.05, -118.24],
  saoPaulo: [-23.55, -46.63],
  johannesburg: [-26.2, 28.05],
}

const ROUTES: [keyof typeof CITIES, keyof typeof CITIES][] = [
  // Indian domestic
  ['delhi', 'mumbai'],
  ['mumbai', 'bengaluru'],
  ['bengaluru', 'delhi'],
  ['hyderabad', 'kolkata'],
  ['chennai', 'delhi'],
  ['hyderabad', 'mumbai'],
  ['kolkata', 'bengaluru'],
  // International and long haul
  ['delhi', 'london'],
  ['mumbai', 'dubai'],
  ['chennai', 'singapore'],
  ['bengaluru', 'frankfurt'],
  ['singapore', 'sydney'],
  ['hongKong', 'tokyo'],
  ['london', 'newYork'],
  ['tokyo', 'losAngeles'],
  ['johannesburg', 'saoPaulo'],
]

const ALTITUDE = 1.03 // above the clouds (1.018), below the beacon heads (1.05)
const CRUISE = 0.035 // radians of arc per second
const TRAIL_ARC = 0.11 // trail length, in radians of arc
const TRAIL_POINTS = 18
const PLANE_SIZE = 0.0095 // wingspan, in Earth radii (a beacon head is 0.022 across)

interface Plane {
  from: Vector3
  to: Vector3
  angle: number
  t: number // 0..1 along the route
  direction: 1 | -1 // out and back
}

/** A minimal winged silhouette: nose +Z, wings along X, fin up +Y. */
function planeGeometry() {
  const s = PLANE_SIZE
  const triangles = [
    // fuselage
    [0, 0, 0.5, 0.06, 0, 0, -0.06, 0, 0],
    [0.06, 0, 0, 0, 0, -0.5, -0.06, 0, 0],
    // wings
    [0.05, 0, 0.14, 0.5, 0, -0.16, 0.05, 0, -0.1],
    [-0.05, 0, 0.14, -0.05, 0, -0.1, -0.5, 0, -0.16],
    // tailplane
    [0.03, 0, -0.34, 0.19, 0, -0.5, 0.03, 0, -0.47],
    [-0.03, 0, -0.34, -0.03, 0, -0.47, -0.19, 0, -0.5],
    // fin
    [0, 0, -0.3, 0, 0.16, -0.5, 0, 0, -0.5],
  ].flat()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(triangles.map((v) => v * s), 3))
  return geometry
}

/** A point along the great circle from a to b, written into out. */
function slerpInto(out: Vector3, a: Vector3, b: Vector3, angle: number, t: number) {
  if (angle < 1e-6) return out.copy(a)
  const sin = Math.sin(angle)
  const wa = Math.sin((1 - t) * angle) / sin
  const wb = Math.sin(t * angle) / sin
  return out.set(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb)
}

export class AirTraffic {
  readonly group = new Group()
  private planes: Plane[]
  private mesh: InstancedMesh
  private trails: LineSegments
  private trailPositions: Float32Array
  private planeMaterial: MeshBasicMaterial
  private trailMaterial: ShaderMaterial
  private matrix = new Matrix4()
  private point = new Vector3()
  private ahead = new Vector3()
  private forward = new Vector3()
  private up = new Vector3()
  private right = new Vector3()

  constructor(sunInView: Vector3) {
    const random = seededRandom(747)
    this.planes = ROUTES.map(([a, b]) => {
      const from = new Vector3(...latLngToVector(...CITIES[a]))
      const to = new Vector3(...latLngToVector(...CITIES[b]))
      return { from, to, angle: from.angleTo(to), t: random(), direction: random() < 0.5 ? 1 : -1 }
    })

    this.planeMaterial = new MeshBasicMaterial({
      color: 0xf2f6ff,
      side: DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
    this.mesh = new InstancedMesh(planeGeometry(), this.planeMaterial, this.planes.length)
    this.mesh.frustumCulled = false // instances move all over the globe
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)

    // Every trail in one buffer of line segments: TRAIL_POINTS - 1 segments each.
    const segments = this.planes.length * (TRAIL_POINTS - 1)
    this.trailPositions = new Float32Array(segments * 2 * 3)
    const fades = new Float32Array(segments * 2)
    for (let p = 0; p < this.planes.length; p++) {
      for (let k = 0; k < TRAIL_POINTS - 1; k++) {
        const i = (p * (TRAIL_POINTS - 1) + k) * 2
        fades[i] = 1 - k / (TRAIL_POINTS - 1)
        fades[i + 1] = 1 - (k + 1) / (TRAIL_POINTS - 1)
      }
    }
    const trailGeometry = new BufferGeometry()
    // BufferAttribute keeps this very array (Float32BufferAttribute would copy it).
    trailGeometry.setAttribute('position', new BufferAttribute(this.trailPositions, 3).setUsage(DynamicDrawUsage))
    trailGeometry.setAttribute('aFade', new Float32BufferAttribute(fades, 1))
    this.trailMaterial = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { sun: { value: sunInView }, opacity: { value: 1 } }, // the scene's shared sun vector
      vertexShader: `
        attribute float aFade;
        varying float vFade;
        varying vec3 vNormal;
        void main() {
          vFade = aFade;
          vNormal = normalize(normalMatrix * position); // the globe is centred at the origin
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 sun;
        uniform float opacity;
        varying float vFade;
        varying vec3 vNormal;
        void main() {
          float day = smoothstep(-0.15, 0.3, dot(normalize(vNormal), sun));
          vec3 colour = mix(vec3(0.86, 0.8, 0.72), vec3(0.78, 0.94, 1.0), day);
          float alpha = vFade * vFade * mix(0.22, 0.5, day) * opacity;
          gl_FragColor = vec4(colour, alpha);
          #include <colorspace_fragment>
        }`,
    })
    this.trails = new LineSegments(trailGeometry, this.trailMaterial)
    this.trails.frustumCulled = false

    this.group.add(this.trails, this.mesh)
    this.layout()
  }

  /** Contrails on or off (off on slow devices). */
  setTrails(visible: boolean) {
    this.trails.visible = visible
  }

  get count() {
    return this.planes.length
  }

  /**
   * Move the fleet on by `seconds` (0 freezes it: reduced motion) and fade
   * it by camera distance, so it never sits over a store up close.
   */
  update(seconds: number, cameraDistance: number) {
    const fade = smoothstep(1.55, 2.3, cameraDistance)
    this.group.visible = fade > 0.01
    this.planeMaterial.opacity = 0.92 * fade
    this.trailMaterial.uniforms.opacity.value = fade
    if (!this.group.visible) return
    if (seconds > 0) {
      for (const plane of this.planes) {
        plane.t += (plane.direction * CRUISE * seconds) / Math.max(plane.angle, 0.05)
        if (plane.t >= 1 || plane.t <= 0) {
          // Arrived: turn round for the return leg.
          plane.t = Math.min(1, Math.max(0, plane.t))
          plane.direction = plane.direction === 1 ? -1 : 1
        }
      }
      this.layout()
    }
  }

  private layout() {
    const positions = this.trailPositions
    this.planes.forEach((plane, p) => {
      const { from, to, angle, t, direction } = plane
      // A gentle climb and descent at each end of the route.
      const height = (u: number) => ALTITUDE - 0.006 * (1 - Math.sin(Math.PI * Math.min(1, Math.max(0, u))))
      slerpInto(this.point, from, to, angle, t).multiplyScalar(height(t))
      const step = (direction * 0.002) / Math.max(angle, 0.05)
      slerpInto(this.ahead, from, to, angle, t + step).multiplyScalar(height(t + step))
      this.up.copy(this.point).normalize()
      this.forward.subVectors(this.ahead, this.point)
      this.forward.addScaledVector(this.up, -this.forward.dot(this.up)).normalize()
      this.right.crossVectors(this.up, this.forward).normalize()
      this.matrix.makeBasis(this.right, this.up, this.forward).setPosition(this.point)
      this.mesh.setMatrixAt(p, this.matrix)

      // The trail runs back along the route behind the plane, never past its start.
      const span = Math.min(TRAIL_ARC / Math.max(angle, 0.05), direction === 1 ? t : 1 - t)
      let previous: number[] | null = null
      for (let k = 0; k < TRAIL_POINTS; k++) {
        const u = t - direction * span * (k / (TRAIL_POINTS - 1))
        slerpInto(this.ahead, from, to, angle, u).multiplyScalar(height(u) - 0.001)
        const current = [this.ahead.x, this.ahead.y, this.ahead.z]
        if (previous) {
          const i = (p * (TRAIL_POINTS - 1) + k - 1) * 6
          positions.set(previous, i)
          positions.set(current, i + 3)
        }
        previous = current
      }
    })
    this.mesh.instanceMatrix.needsUpdate = true
    this.trails.geometry.attributes.position.needsUpdate = true
  }

  dispose() {
    this.group.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.dispose()
    this.planeMaterial.dispose()
    this.trails.geometry.dispose()
    this.trailMaterial.dispose()
  }
}
