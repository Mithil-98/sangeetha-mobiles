import {
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  type Material,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Points,
  Raycaster,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  angleBetween,
  arcPoints,
  clusterPoints,
  easeInOutCubic,
  easeInOutQuint,
  easeOutCubic,
  latLngToVector,
  normalize,
  slerp,
  type Cluster,
  type Vec3,
} from '../../../utils/globeMath'
import { AirTraffic } from './airTraffic'
import { Aurora } from './aurora'
import { Orbiters } from './orbiters'
import { QualityGuard } from './qualityGuard'
import { DEMO_NIGHT_SUN, subsolarPoint, type SunPoint } from './sunPosition'
import { paintClouds, paintEarth, paintMoon } from './landTexture'
import { seededRandom, smoothstep } from './noise'

export type BeaconLevel = 'in' | 'low' | 'out' | null

export interface GlobeBeacon {
  key: string
  lat: number
  lng: number
  level: BeaconLevel
}

/** Live: the real sun for the current time. Night: India on the night side, for a demo. */
export type SunMode = 'live' | 'night'

export interface GlobeHover {
  keys: string[]
}

export interface GlobeCallbacks {
  onSelect: (key: string) => void
  onHover: (hover: GlobeHover | null) => void
  onContextLost: () => void
}

const BRAND_RED = 0xb3261e
const LEVEL_COLOURS: Record<'in' | 'low' | 'out', number> = { in: 0x208356, low: 0xa86400, out: 0x8a8f98 }
const INDIA: Vec3 = latLngToVector(20.5, 79)
const ORBIT_DISTANCE = 4.4 // wide enough for the whole lit planet, its glow and the stars
const REGION_DISTANCE = 1.95
const STORE_DISTANCE = 1.42
const MIN_RADIUS = 1.12 // the camera never gets closer than this to the centre
const BEACON_LIFT = 0.05
const CLOUD_DRIFT = 0.0000075 // radians per millisecond (one turn in ~14 minutes)
const CLOUD_RADIUS = 1.018 // a little above the land, well below the beacon heads
const MOON_DEPTH = 12 // in front of the stars, far behind the Earth
const MOON_SCREEN_RADIUS = 0.05 // in units of half the view's height

interface Pose {
  dir: Vec3 // where the camera is, as a direction from the centre
  dist: number // how far from the centre
  target: Vec3 // what it looks at
}

interface Flight {
  from: Pose
  to: Pose
  start: number
  duration: number
  bump: number // extra height mid-way, for long store-to-store hops
  voyage?: boolean // store to store: up to space, across, and down again
  onDone?: () => void
}

interface BeaconView {
  cluster: Cluster<GlobeBeacon>
  group: Group
  head: Mesh
  ring: Mesh
  hit: Mesh
  phase: number
  surface: Vector3
}

const toVec = (v: Vector3): Vec3 => [v.x, v.y, v.z]
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * The 3D store globe, written against three.js directly so React only has
 * to create it, pass it data and call dispose(). Everything it allocates
 * (renderer, geometries, materials, textures, listeners, observers) is
 * released in dispose(), so React StrictMode's double mount in development
 * never leaks a WebGL context.
 */
export class GlobeScene {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(38, 1, 0.01, 100)
  private controls: OrbitControls
  private raycaster = new Raycaster()
  private pointer = new Vector2()
  private pointerFresh = false
  private pointerInside = false
  private downAt: { x: number; y: number } | null = null
  private earth: Mesh
  private beaconLayer = new Group()
  private beaconGeometries: BufferGeometry[]
  private beacons: BeaconView[] = []
  private arcLayer = new Group()
  private hopArc: { line: Line; start: number; duration: number } | null = null
  private locationArc: Line | null = null
  private locationMarker: Group | null = null
  private flight: Flight | null = null
  private data: GlobeBeacon[] = []
  private selectedKey: string | null = null
  private flownTo: string | null = null // the store the camera last flew to
  private clusterLevel = -1
  private hoveredKey: string | null = null
  private location: { lat: number; lng: number } | null = null
  private reducedMotion: boolean
  private stockMode = false
  private width = 1
  private height = 1
  private running = false
  private onScreen = true
  private active = true
  private disposed = false
  private resizeObserver: ResizeObserver
  private intersectionObserver: IntersectionObserver | null = null
  private tooltip: HTMLElement | null = null
  private container: HTMLElement
  private callbacks: GlobeCallbacks
  private cleanups: (() => void)[] = []
  private clouds: Mesh
  private moon: Mesh
  private air: AirTraffic
  private orbiters: Orbiters
  private aurora: Aurora
  private quality = new QualityGuard()
  private sun: DirectionalLight
  private sunMode: SunMode = 'live'
  private sunPoint: SunPoint = subsolarPoint()
  private sunWorld = new Vector3()
  private sunView = new Vector3() // shared by every shader that needs the sun
  private sunCheckedAt = -Infinity
  private stars: Points | null = null
  private previewKey: string | null = null
  private previewArc: Line | null = null
  private moonFits = true
  private starUniforms = { time: { value: 0 }, twinkle: { value: 1 }, pixelRatio: { value: 1 } }
  private lastFrame = -1

  constructor(container: HTMLElement, callbacks: GlobeCallbacks, options: { reducedMotion: boolean }) {
    this.container = container
    this.callbacks = callbacks
    this.reducedMotion = options.reducedMotion

    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.outputColorSpace = SRGBColorSpace
    const canvas = this.renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.setAttribute('aria-hidden', 'true')
    container.appendChild(canvas)

    // Earth: bundled Natural Earth land painted on canvases (sharper on big
    // screens that can take it), with smoother oceans that catch the sun.
    const large = container.clientWidth >= 700 && this.renderer.capabilities.maxTextureSize >= 8192
    const painted = paintEarth(large ? 4096 : 2048)
    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    const colour = new CanvasTexture(painted.colour)
    colour.colorSpace = SRGBColorSpace
    colour.anisotropy = anisotropy
    const roughness = new CanvasTexture(painted.roughness)
    const lights = new CanvasTexture(painted.lights)
    lights.colorSpace = SRGBColorSpace
    lights.anisotropy = anisotropy
    this.earth = new Mesh(new SphereGeometry(1, 112, 80), this.earthMaterial(colour, roughness, lights))
    this.scene.add(this.earth)

    // A thin layer of wispy procedural clouds just above the surface.
    const cloudTexture = new CanvasTexture(paintClouds())
    cloudTexture.anisotropy = anisotropy
    this.clouds = new Mesh(new SphereGeometry(CLOUD_RADIUS, 72, 48), this.cloudMaterial(cloudTexture))
    this.clouds.rotation.y = 0.6
    this.scene.add(this.clouds, this.atmosphere(), this.rim(), this.starfield())

    // A few tiny planes on great-circle routes, with faint contrails.
    this.air = new AirTraffic(this.sunInView())
    this.scene.add(this.air.group)

    // Satellites on high slow orbits (with pulses over store hubs), and
    // aurora round both poles.
    this.orbiters = new Orbiters()
    this.aurora = new Aurora(this.sunInView())
    this.scene.add(this.orbiters.group, ...this.aurora.meshes)

    // A small, quiet Moon, fixed in the top-right of the view (clear of the
    // Earth and the controls) and fading away as the camera comes down.
    this.moon = this.makeMoon()
    this.camera.add(this.moon)

    // The real sun, placed from the clock (see sunPosition.ts), and a soft
    // cool fill so the night side's coasts never go completely black.
    // Beacons are unlit, so they glow by day and by night.
    this.scene.add(new AmbientLight(0x8ea6cc, 0.17))
    this.sun = new DirectionalLight(0xfff0dc, 3.6)
    this.scene.add(this.sun, this.sun.target) // the target stays at the centre
    this.placeSun()
    this.scene.add(this.camera)
    this.scene.add(this.beaconLayer, this.arcLayer)

    this.beaconGeometries = [
      new SphereGeometry(0.011, 20, 12),
      new CylinderGeometry(0.0022, 0.0022, BEACON_LIFT, 8),
      new RingGeometry(0.013, 0.017, 48),
      new SphereGeometry(0.045, 8, 6),
    ]

    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.enablePan = false
    this.controls.rotateSpeed = 0.45
    this.controls.zoomSpeed = 0.7
    this.controls.minDistance = 0.25
    this.controls.maxDistance = 6
    this.applyPose({ dir: latLngToVector(14, 32), dist: ORBIT_DISTANCE, target: [0, 0, 0] })

    this.listen(canvas, 'webglcontextlost', (event) => {
      event.preventDefault()
      this.stop()
      this.callbacks.onContextLost()
    })
    this.listen(canvas, 'pointermove', (event) => this.onPointerMove(event as PointerEvent))
    this.listen(canvas, 'pointerleave', () => {
      this.pointerInside = false
      this.setHovered(null)
    })
    this.listen(canvas, 'pointerdown', (event) => {
      const e = event as PointerEvent
      this.downAt = { x: e.clientX, y: e.clientY }
      this.interrupt()
    })
    this.listen(canvas, 'pointerup', (event) => this.onPointerUp(event as PointerEvent))
    this.listen(canvas, 'wheel', () => this.interrupt(), { passive: true })
    this.listen(document, 'visibilitychange', () => this.updateRunning())

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    if ('IntersectionObserver' in window) {
      this.intersectionObserver = new IntersectionObserver(([entry]) => {
        this.onScreen = entry?.isIntersecting ?? true
        this.updateRunning()
      })
      this.intersectionObserver.observe(container)
    }
    this.resize()

    // A slow turn toward India; any drag, scroll or flight stops it.
    if (this.reducedMotion) this.applyPose(this.orbitPose(INDIA))
    else this.fly(this.orbitPose(INDIA), 3800)
    this.updateRunning()
    if (import.meta.env.DEV) {
      const debug = window as unknown as { __storeGlobe?: unknown; __globeQualityLock?: unknown }
      debug.__storeGlobe = this
      if (typeof debug.__globeQualityLock === 'number') this.quality.locked = debug.__globeQualityLock
    }
  }

  /** For development checks only (camera distance, cloud drift, flight). */
  debugState() {
    return {
      cameraDistance: this.camera.position.length(),
      cloudRotation: this.clouds.rotation.y,
      planes: this.air.count,
      planesVisible: this.air.group.visible,
      sunMode: this.sunMode,
      sun: { lat: Math.round(this.sunPoint.lat * 10) / 10, lng: Math.round(this.sunPoint.lng * 10) / 10 },
      quality: this.quality.level,
      auroraVisible: this.aurora.meshes[0].visible,
      satellitesVisible: this.orbiters.group.visible,
      flying: Boolean(this.flight),
    }
  }

  // ---------------------------------------------------------------- public

  setTooltip(element: HTMLElement | null) {
    this.tooltip = element
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced
    this.starUniforms.twinkle.value = reduced ? 0 : 1
    if (reduced && this.flight) this.finishFlight()
  }

  /** Light the Earth by the real clock, or put India on the night side for a demo. */
  setSunMode(mode: SunMode) {
    if (mode === this.sunMode) return
    this.sunMode = mode
    this.placeSun()
    // Reduced motion: no animated change, just a quick fade to the new light.
    if (this.reducedMotion) this.renderer.domElement.animate?.([{ opacity: 0.4 }, { opacity: 1 }], { duration: 220 })
  }

  /**
   * Preview the trip to a store (a card hovered or focused in the list):
   * an arc from the chosen store, or the shopper's location, to it. With
   * neither, its beacon is highlighted instead.
   */
  setPreview(key: string | null) {
    if (key === this.previewKey) return
    this.previewKey = key
    const target = key ? this.data.find((b) => b.key === key) : null
    const chosen = this.selectedKey ? this.data.find((b) => b.key === this.selectedKey) : null
    const from = chosen && chosen.key !== key ? chosen : this.location
    const arc =
      target && from
        ? this.makeArc(latLngToVector(from.lat, from.lng), latLngToVector(target.lat, target.lng), 0xdfeaff, 0.55)
        : null
    this.previewArc = this.replace(this.previewArc, arc)
    if (!target) {
      this.setHovered(null)
      return
    }
    if (!from) {
      const beacon = this.beacons.find((b) => b.cluster.members.some((m) => m.key === target.key))
      this.setHovered(beacon ? beacon.cluster.key : null)
    }
  }

  setActive(active: boolean) {
    this.active = active
    this.updateRunning()
  }

  /** Let the globe take drags and pinches (true) or leave touches to page scrolling (false). */
  setInteractive(interactive: boolean) {
    this.controls.enabled = interactive && !this.flight
    this.controls.enableRotate = interactive
    this.controls.enableZoom = interactive
    this.renderer.domElement.style.touchAction = interactive ? 'none' : 'pan-y'
  }

  setStores(beacons: GlobeBeacon[], stockMode: boolean) {
    this.data = beacons
    // One pulse point per city (stores within about half a degree).
    const hubs = new Map<string, Vector3>()
    for (const b of beacons) hubs.set(`${Math.round(b.lat * 2)}:${Math.round(b.lng * 2)}`, new Vector3(...latLngToVector(b.lat, b.lng)))
    this.orbiters.setHubs([...hubs.values()])
    this.stockMode = stockMode
    this.clusterLevel = -1 // rebuild on the next frame
    this.updateLocationArc()
    // A store chosen before the list arrived (a shared link): fly there now.
    if (this.selectedKey && this.flownTo !== this.selectedKey) {
      const key = this.selectedKey
      this.selectedKey = null
      this.select(key)
    }
  }

  setLocation(location: { lat: number; lng: number } | null) {
    this.location = location
    this.locationMarker = this.replace(this.locationMarker, location ? this.makeLocationMarker(location) : null)
    this.updateLocationArc()
  }

  /** Fly to a store (diving in from orbit, or hopping in a high arc from another store), or back to orbit. */
  select(key: string | null) {
    // Nothing to do (e.g. the first render, with no store chosen): don't
    // interrupt the opening turn toward India.
    if (key === this.selectedKey && (key === null || key === this.flownTo)) return
    const previous = this.flownTo ? this.data.find((b) => b.key === this.flownTo) : null
    this.selectedKey = key
    this.clusterLevel = -1
    const store = key ? this.data.find((b) => b.key === key) : null
    this.updateLocationArc()
    if (!store) {
      // A store not loaded yet waits for setStores; no store means orbit.
      if (!key) {
        this.flownTo = null
        this.orbit()
      }
      return
    }
    this.flownTo = store.key
    const to = this.storePose(store)
    if (previous && previous.key !== store.key && this.isNear(previous)) {
      const a = latLngToVector(previous.lat, previous.lng)
      const b = latLngToVector(store.lat, store.lng)
      // Store to store: pull back to space, swing round, dive back in.
      const angle = angleBetween(a, b)
      const duration = Math.min(3400, 3000 + angle * 900)
      this.drawHopArc(a, b, duration)
      this.fly(to, duration, { voyage: true })
    } else {
      this.fly(to, 2400) // the dive from space
    }
  }

  orbit() {
    const from = this.currentPose()
    const facing = this.selectedKey ? from.target : from.dir
    this.fly(this.orbitPose(Math.hypot(...facing) > 0.01 ? facing : INDIA), 1900) // the pull-back
  }

  zoom(direction: 1 | -1) {
    const pose = this.currentPose()
    const target = new Vector3(...pose.target)
    const offset = this.camera.position.clone().sub(target)
    const length = Math.min(6, Math.max(0.3, offset.length() * (direction > 0 ? 0.72 : 1.38)))
    const position = target.clone().add(offset.setLength(length))
    if (position.length() < MIN_RADIUS) position.setLength(MIN_RADIUS)
    this.fly({ dir: toVec(position.clone().normalize()), dist: position.length(), target: pose.target }, 380)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stop()
    this.cleanups.forEach((cleanup) => cleanup())
    this.cleanups = []
    this.resizeObserver.disconnect()
    this.intersectionObserver?.disconnect()
    this.controls.dispose()
    this.air.dispose()
    this.orbiters.dispose()
    this.aurora.dispose()
    const textures = new Set<Texture>()
    this.scene.traverse((object) => {
      const mesh = object as Mesh
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      for (const material of materials) {
        texturesOf(material).forEach((texture) => textures.add(texture))
        material.dispose()
      }
    })
    this.beaconGeometries.forEach((geometry) => geometry.dispose())
    textures.forEach((texture) => texture.dispose())
    this.scene.clear()
    this.renderer.setAnimationLoop(null)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
    this.tooltip = null
    if (import.meta.env.DEV) {
      const debug = window as unknown as { __storeGlobe?: unknown }
      if (debug.__storeGlobe === this) delete debug.__storeGlobe
    }
  }

  // ------------------------------------------------------------- the loop

  private updateRunning() {
    const shouldRun = !this.disposed && this.active && this.onScreen && document.visibilityState !== 'hidden'
    if (shouldRun === this.running) return
    this.running = shouldRun
    this.lastFrame = -1
    this.quality.reset()
    this.renderer.setAnimationLoop(shouldRun ? (time) => this.frame(time) : null)
  }

  private stop() {
    this.running = false
    this.renderer.setAnimationLoop(null)
  }

  private frame(time: number) {
    // Time since the last frame, capped so a paused tab doesn't jump ahead.
    const delta = this.lastFrame < 0 ? 0 : Math.min(50, time - this.lastFrame)
    this.lastFrame = time
    if (!this.reducedMotion) {
      this.clouds.rotation.y += delta * CLOUD_DRIFT
      this.starUniforms.time.value = time / 1000
    }
    if (this.flight) this.stepFlight(time)
    else {
      this.controls.update()
      // Orbiting round a store could swing the camera into the Earth: keep it out.
      if (this.camera.position.length() < MIN_RADIUS) this.camera.position.setLength(MIN_RADIUS)
    }
    const level = this.levelFor(this.camera.position.length() - 1)
    if (level !== this.clusterLevel) this.rebuildBeacons(level)
    this.animateBeacons(time)
    this.animateHopArc(time)
    this.updateMoon()
    const seconds = this.reducedMotion ? 0 : delta / 1000
    const distance = this.camera.position.length()
    const full = this.quality.level < 3
    this.air.update(seconds, distance)
    this.orbiters.update(seconds, distance, full)
    this.aurora.update(seconds, distance, full)
    this.updateSun(time)
    const changed = this.quality.sample(delta)
    if (changed !== null) this.applyQuality(changed)
    if (this.pointerFresh) this.updateHover()
    this.positionTooltip()
    this.renderer.render(this.scene, this.camera)
  }

  // ------------------------------------------------------------- the camera

  private orbitPose(facing: Vec3): Pose {
    return { dir: normalize(facing), dist: ORBIT_DISTANCE, target: [0, 0, 0] }
  }

  /** A tilted, off-axis view: the camera sits south and a little west of the store, looking at it. */
  private storePose(store: GlobeBeacon): Pose {
    return {
      dir: latLngToVector(store.lat - 7.5, store.lng - 3),
      dist: STORE_DISTANCE,
      target: latLngToVector(store.lat, store.lng, 1),
    }
  }

  private currentPose(): Pose {
    const position = this.camera.position
    return { dir: toVec(position.clone().normalize()), dist: position.length(), target: toVec(this.controls.target) }
  }

  private applyPose(pose: Pose) {
    const [x, y, z] = pose.dir
    this.camera.position.set(x, y, z).setLength(Math.max(MIN_RADIUS, pose.dist))
    this.controls.target.set(...pose.target)
    this.camera.lookAt(this.controls.target)
  }

  private fly(to: Pose, duration: number, options: { bump?: number; voyage?: boolean } = {}) {
    if (this.reducedMotion || duration <= 0) {
      this.flight = null
      this.applyPose(to)
      this.controls.enabled = this.controls.enableRotate
      // Reduced motion: no flight, just a quick fade into the new view.
      if (this.reducedMotion && duration > 400) {
        this.renderer.domElement.animate?.([{ opacity: 0.35 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' })
      }
      return
    }
    this.flight = { from: this.currentPose(), to, start: -1, duration, bump: options.bump ?? 0, voyage: options.voyage }
    this.controls.enabled = false
  }

  private stepFlight(time: number) {
    const flight = this.flight
    if (!flight) return
    if (flight.start < 0) flight.start = time
    const raw = Math.min(1, (time - flight.start) / flight.duration)
    if (flight.voyage) {
      this.applyPose(this.voyagePose(flight, raw))
      if (raw >= 1) this.finishFlight()
      return
    }
    const t = easeInOutCubic(raw) // where the camera is over the Earth
    const height = easeInOutQuint(raw) // how high: a long glide, then a soft landing
    // The view turns to its new subject a little ahead of the camera, so a
    // dive is already looking at the store as it comes down.
    const look = easeOutCubic(Math.min(1, raw * 1.15))
    const { from, to } = flight
    // The camera moves along a great circle at a height that never drops
    // below the lower of the two ends (plus a parabolic lift for hops), so
    // a flight can never pass through the Earth.
    const dist = lerp(from.dist, to.dist, height) + flight.bump * 4 * raw * (1 - raw)
    const fromLength = Math.hypot(...from.target)
    const toLength = Math.hypot(...to.target)
    let target: Vec3
    if (fromLength > 0.01 && toLength > 0.01) {
      const [x, y, z] = slerp(from.target, to.target, look)
      const length = lerp(fromLength, toLength, look)
      target = [x * length, y * length, z * length]
    } else {
      target = [lerp(from.target[0], to.target[0], look), lerp(from.target[1], to.target[1], look), lerp(from.target[2], to.target[2], look)]
    }
    this.applyPose({ dir: slerp(from.dir, to.dir, t), dist, target })
    if (raw >= 1) this.finishFlight()
  }

  /**
   * One continuous store-to-store voyage in three overlapping beats:
   * climb to orbit height looking back at the whole Earth (0-40%), swing
   * round at that height towards the new store (15-80%), then dive into the
   * tilted close-up (52-100%). The beats overlap so the camera never stops,
   * and its top speed stays close to a plain dive's.
   */
  private voyagePose(flight: Flight, raw: number): Pose {
    const { from, to } = flight
    const span = (start: number, end: number) => Math.min(1, Math.max(0, (raw - start) / (end - start)))
    const up = easeInOutCubic(span(0, 0.4))
    const across = easeInOutCubic(span(0.15, 0.8))
    const down = easeInOutCubic(span(0.52, 1))
    const lookIn = easeOutCubic(span(0.58, 0.96))
    const space = Math.max(ORBIT_DISTANCE, from.dist, to.dist)
    const dist = lerp(lerp(from.dist, space, up), to.dist, down)
    // In space the view settles on the Earth's centre, then on the new store.
    const target = from.target.map((value, i) => lerp(lerp(value, 0, up), to.target[i], lookIn)) as Vec3
    return { dir: slerp(from.dir, to.dir, across), dist, target }
  }

  private finishFlight() {
    const flight = this.flight
    if (!flight) return
    this.flight = null
    this.applyPose(flight.to)
    this.controls.enabled = this.controls.enableRotate
    flight.onDone?.()
  }

  /** A drag or scroll takes over at once: any flight (or the opening turn) stops where it is. */
  private interrupt() {
    if (!this.flight) return
    this.flight = null
    this.controls.enabled = this.controls.enableRotate
  }

  /** True when a store is close enough to the view for a hop (not a fresh dive from space). */
  private isNear(store: GlobeBeacon) {
    return this.camera.position.length() < REGION_DISTANCE + 0.2 && Boolean(this.data.find((b) => b.key === store.key))
  }

  private resize() {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.width = width
    this.height = height
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.placeMoon()
  }

  // ------------------------------------------------------------- beacons

  /** Cluster distance, in degrees of arc, by camera height: wide from space, none up close. */
  private levelFor(altitude: number) {
    if (altitude > 1.6) return 5
    if (altitude > 0.75) return 1.5
    return 0
  }

  private rebuildBeacons(level: number) {
    this.clusterLevel = level
    for (const beacon of this.beacons) this.disposeObject(beacon.group, false)
    this.beaconLayer.clear()
    this.beacons = []
    const [headGeometry, stalkGeometry, ringGeometry, hitGeometry] = this.beaconGeometries
    // The selected store is never hidden inside a cluster.
    const selected = this.data.filter((b) => b.key === this.selectedKey)
    const others = this.data.filter((b) => b.key !== this.selectedKey)
    const clusters = [...selected.map((b) => ({ key: b.key, members: [b], lat: b.lat, lng: b.lng })), ...clusterPoints(others, level)]
    clusters.forEach((cluster, index) => {
      const colour = this.colourFor(cluster.members)
      const isSelected = cluster.key === this.selectedKey
      const surface = new Vector3(...latLngToVector(cluster.lat, cluster.lng, 1))
      const normal = surface.clone().normalize()
      const group = new Group()
      group.position.copy(surface)
      group.lookAt(surface.clone().multiplyScalar(2)) // +z of the group points out of the Earth

      const stalk = new Mesh(stalkGeometry, new MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.75 }))
      stalk.rotation.x = Math.PI / 2
      stalk.position.z = BEACON_LIFT / 2
      const head = new Mesh(headGeometry, new MeshBasicMaterial({ color: isSelected ? 0xffffff : colour }))
      head.position.z = BEACON_LIFT
      const scale = isSelected ? 1.7 : cluster.members.length > 1 ? 1.45 : 1
      head.scale.setScalar(scale)
      const glow = new Sprite(
        new SpriteMaterial({ map: this.glowTexture(), color: colour, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }),
      )
      glow.scale.setScalar(0.07 * scale)
      glow.position.z = BEACON_LIFT
      const ring = new Mesh(
        ringGeometry,
        new MeshBasicMaterial({ color: isSelected ? 0xffffff : colour, transparent: true, opacity: 0.6, side: DoubleSide, depthWrite: false }),
      )
      ring.position.z = 0.001
      const hit = new Mesh(hitGeometry, new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }))
      hit.position.z = BEACON_LIFT * 0.7
      group.add(stalk, head, glow, ring, hit)
      if (cluster.members.length > 1) {
        const label = this.countLabel(cluster.members.length)
        label.position.z = BEACON_LIFT + 0.035
        group.add(label)
      }
      group.userData.normal = normal
      this.beaconLayer.add(group)
      this.beacons.push({ cluster, group, head, ring, hit, phase: index * 0.37, surface })
    })
    if (this.hoveredKey && !this.beacons.some((b) => b.cluster.key === this.hoveredKey)) this.setHovered(null)
  }

  private colourFor(members: GlobeBeacon[]) {
    if (!this.stockMode) return BRAND_RED
    const levels = members.map((m) => m.level)
    if (levels.includes('in')) return LEVEL_COLOURS.in
    if (levels.includes('low')) return LEVEL_COLOURS.low
    return LEVEL_COLOURS.out
  }

  private animateBeacons(time: number) {
    for (const beacon of this.beacons) {
      // Pins keep about the same size on screen: full size from orbit,
      // much smaller up close, so a store view isn't filled by its own pin.
      const distance = this.camera.position.distanceTo(beacon.surface)
      beacon.group.scale.setScalar(Math.min(1, Math.max(0.16, distance / 2.6)))
      const material = beacon.ring.material as MeshBasicMaterial
      if (this.reducedMotion) {
        beacon.ring.scale.setScalar(1.8)
        material.opacity = 0.35
        continue
      }
      const t = ((time / 1000) * 0.55 + beacon.phase) % 1
      beacon.ring.scale.setScalar(1 + t * 3.2)
      material.opacity = 0.7 * (1 - t) ** 1.6
    }
  }

  // ------------------------------------------------------------- arcs

  private makeArc(a: Vec3, b: Vec3, colour: number, opacity: number) {
    const points = arcPoints(a, b, 96)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(points.flat(), 3))
    return new Line(geometry, new LineBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }))
  }

  private drawHopArc(a: Vec3, b: Vec3, duration: number) {
    if (this.hopArc) this.disposeObject(this.hopArc.line)
    const line = this.makeArc(a, b, 0xffffff, 0.85)
    line.geometry.setDrawRange(0, 0)
    this.arcLayer.add(line)
    this.hopArc = { line, start: performance.now(), duration }
  }

  private animateHopArc(time: number) {
    const arc = this.hopArc
    if (!arc) return
    const elapsed = time - arc.start
    const count = arc.line.geometry.getAttribute('position').count
    const drawn = Math.min(1, elapsed / arc.duration)
    arc.line.geometry.setDrawRange(0, Math.ceil(count * drawn))
    const fade = Math.max(0, (elapsed - arc.duration) / 1200)
    ;(arc.line.material as LineBasicMaterial).opacity = 0.85 * (1 - fade)
    if (fade >= 1) {
      this.disposeObject(arc.line)
      this.hopArc = null
    }
  }

  private updateLocationArc() {
    const store = this.selectedKey ? this.data.find((b) => b.key === this.selectedKey) : null
    const arc =
      this.location && store
        ? this.makeArc(latLngToVector(this.location.lat, this.location.lng), latLngToVector(store.lat, store.lng), BRAND_RED, 0.9)
        : null
    this.locationArc = this.replace(this.locationArc, arc)
  }

  private makeLocationMarker(location: { lat: number; lng: number }) {
    const group = new Group()
    const surface = new Vector3(...latLngToVector(location.lat, location.lng, 1.002))
    group.position.copy(surface)
    group.lookAt(surface.clone().multiplyScalar(2))
    const dot = new Mesh(new SphereGeometry(0.008, 16, 10), new MeshBasicMaterial({ color: 0xffffff }))
    const halo = new Mesh(
      new RingGeometry(0.012, 0.016, 40),
      new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false }),
    )
    group.add(dot, halo)
    return group
  }

  /** Swap one object in the arc layer for another, disposing the old one. */
  private replace<T extends Object3D>(old: T | null, next: T | null): T | null {
    if (old) this.disposeObject(old)
    if (next) this.arcLayer.add(next)
    return next
  }

  // ------------------------------------------------------------- pointer

  private onPointerMove(event: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    this.pointerFresh = true
    this.pointerInside = true
  }

  private onPointerUp(event: PointerEvent) {
    const down = this.downAt
    this.downAt = null
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return
    this.onPointerMove(event)
    const beacon = this.beaconAtPointer()
    if (!beacon) return
    const { members } = beacon.cluster
    if (members.length === 1) this.callbacks.onSelect(members[0].key)
    else {
      // A cluster: come closer so its stores separate.
      const at = latLngToVector(beacon.cluster.lat, beacon.cluster.lng)
      this.fly({ dir: at, dist: REGION_DISTANCE - 0.3, target: [0, 0, 0] }, 1500)
    }
  }

  private beaconAtPointer(): BeaconView | null {
    const origin = this.camera.position.clone()
    const direction = new Vector3(this.pointer.x, this.pointer.y, 0.5).unproject(this.camera).sub(origin).normalize()
    this.raycaster.set(origin, direction)
    const earthHit = this.raycaster.intersectObject(this.earth, false)[0]
    const hits = this.raycaster.intersectObjects(
      this.beacons.map((b) => b.hit),
      false,
    )
    const hit = hits.find((h) => !earthHit || h.distance < earthHit.distance + 0.01)
    return hit ? (this.beacons.find((b) => b.hit === hit.object) ?? null) : null
  }

  private updateHover() {
    this.pointerFresh = false
    if (!this.pointerInside) return
    const beacon = this.beaconAtPointer()
    this.setHovered(beacon?.cluster.key ?? null)
  }

  private setHovered(key: string | null) {
    if (key === this.hoveredKey) return
    this.hoveredKey = key
    this.renderer.domElement.style.cursor = key ? 'pointer' : ''
    const beacon = key ? this.beacons.find((b) => b.cluster.key === key) : null
    this.callbacks.onHover(beacon ? { keys: beacon.cluster.members.map((m) => m.key) } : null)
  }

  private positionTooltip() {
    const element = this.tooltip
    if (!element) return
    const beacon = this.hoveredKey ? this.beacons.find((b) => b.cluster.key === this.hoveredKey) : null
    if (!beacon) {
      element.style.opacity = '0'
      return
    }
    const point = beacon.surface.clone().multiplyScalar(1 + BEACON_LIFT).project(this.camera)
    const x = ((point.x + 1) / 2) * this.width
    const y = ((1 - point.y) / 2) * this.height
    element.style.opacity = '1'
    element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, calc(-100% - 14px))`
  }

  // ------------------------------------------------------------- looks

  /**
   * The sun's direction in view space: one shared vector, handed to every
   * shader that needs it and updated in place each frame (updateSun).
   */
  private sunInView() {
    return this.sunView
  }

  /** Put the sun where the clock (or the demo) says, as a world direction. */
  private placeSun() {
    this.sunPoint = this.sunMode === 'live' ? subsolarPoint() : DEMO_NIGHT_SUN
    this.sunWorld.set(...latLngToVector(this.sunPoint.lat, this.sunPoint.lng))
    this.sun.position.copy(this.sunWorld).multiplyScalar(10)
    this.sunCheckedAt = performance.now()
    this.updateSunView()
  }

  private updateSunView() {
    this.camera.updateMatrixWorld()
    this.sunView.copy(this.sunWorld).transformDirection(this.camera.matrixWorldInverse)
  }

  /** Each frame: follow the camera; every half minute, follow the clock. */
  private updateSun(time: number) {
    if (this.sunMode === 'live' && time - this.sunCheckedAt > 30_000) this.placeSun()
    else this.updateSunView()
  }

  /** Step quality down for slow devices (see qualityGuard.ts). */
  private applyQuality(level: number) {
    const device = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(level >= 2 ? 1 : level >= 1 ? Math.min(device, 1.5) : device)
    this.starUniforms.pixelRatio.value = this.renderer.getPixelRatio()
    this.resize()
    const stars = this.stars?.geometry
    if (stars) stars.setDrawRange(0, level >= 2 ? Math.floor(stars.attributes.position.count / 2) : Infinity)
    this.air.setTrails(level < 2)
    this.clouds.visible = level < 3
  }

  /** The atmosphere: a soft blue glow beyond the horizon, brightest on the sunlit edge. */
  private atmosphere() {
    return new Mesh(
      new SphereGeometry(1.085, 72, 48),
      new ShaderMaterial({
        side: BackSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { glow: { value: new Color(0x8fc2ff) }, sun: { value: this.sunInView() } },
        vertexShader: `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 glow;
          uniform vec3 sun;
          varying vec3 vNormal;
          void main() {
            // Back faces: 0 at the glow's outer edge, ~0.42 at the Earth's
            // edge, so the glow hugs the horizon and fades out into space.
            float depth = -dot(vNormal, vec3(0.0, 0.0, 1.0));
            float rim = pow(smoothstep(0.0, 0.42, depth), 2.2);
            float lit = 0.12 + 0.88 * smoothstep(-0.5, 0.6, dot(vNormal, sun));
            gl_FragColor = vec4(glow, 1.0) * rim * lit * 2.1;
          }`,
      }),
    )
  }

  /** Fresnel haze on the Earth's own edge: thin blue air, only where the sun is. */
  private rim() {
    return new Mesh(
      new SphereGeometry(1.004, 96, 64),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { tint: { value: new Color(0x5fa2ff) }, sun: { value: this.sunInView() } },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vView = normalize(-viewPosition.xyz);
            gl_Position = projectionMatrix * viewPosition;
          }`,
        fragmentShader: `
          uniform vec3 tint;
          uniform vec3 sun;
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            float fresnel = pow(1.0 - max(0.0, dot(vNormal, vView)), 4.0);
            float facing = dot(vNormal, sun);
            float lit = smoothstep(-0.25, 0.6, facing);
            // Twilight: a faint blue-cyan scatter along the terminator, so day
            // fades into night through air instead of at a hard edge.
            float dusk = exp(-pow(facing / 0.2, 2.0));
            vec3 scatter = vec3(0.45, 0.78, 1.0) * dusk * 0.09;
            gl_FragColor = vec4(tint * fresnel * (0.1 + 0.95 * lit) + scatter, 1.0);
          }`,
      }),
    )
  }

  /**
   * A seeded starfield far behind the Earth: many faint pin-points, some
   * brighter ones, faintly warm or cool, with an optional slow twinkle.
   */
  private starfield() {
    const random = seededRandom(1977)
    const count = 3400
    const positions = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    const colours = new Float32Array(count * 3)
    const phases = new Float32Array(count)
    this.starUniforms.pixelRatio.value = this.renderer.getPixelRatio()
    this.starUniforms.twinkle.value = this.reducedMotion ? 0 : 1
    for (let i = 0; i < count; i++) {
      // Even spread over a sphere
      const u = random() * 2 - 1
      const theta = random() * Math.PI * 2
      const r = Math.sqrt(1 - u * u) * 60
      positions.set([r * Math.cos(theta), u * 60, r * Math.sin(theta)], i * 3)
      const big = random() ** 5 // mostly small
      sizes[i] = 0.8 + big * 2.4
      const brightness = 0.3 + 0.62 * random() ** 2 + big * 0.35
      phases[i] = random()
      const warmth = random() - 0.5
      colours.set([brightness * (1 + warmth * 0.12), brightness, brightness * (1 - warmth * 0.12)], i * 3)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('aSize', new Float32BufferAttribute(sizes, 1))
    geometry.setAttribute('aColour', new Float32BufferAttribute(colours, 3))
    geometry.setAttribute('aPhase', new Float32BufferAttribute(phases, 1))
    this.stars = new Points(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: this.starUniforms,
        vertexShader: `
          attribute float aSize;
          attribute vec3 aColour;
          attribute float aPhase;
          uniform float pixelRatio;
          uniform float time;
          uniform float twinkle;
          varying vec3 vColour;
          void main() {
            // A slow, gentle shimmer (off under reduced motion).
            float shimmer = 1.0 - twinkle * 0.35 * (0.5 + 0.5 * sin(time * (0.6 + aPhase * 1.7) + aPhase * 40.0));
            vColour = aColour * shimmer;
            gl_PointSize = aSize * pixelRatio;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          varying vec3 vColour;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(vColour * a, a);
          }`,
      }),
    )
    return this.stars
  }

  /**
   * The Earth's surface: the painted day map, water that catches a soft
   * glint of sun, and city lights that glow only on the night side, fading
   * in across the terminator.
   */
  private earthMaterial(map: Texture, roughnessMap: Texture, lights: Texture) {
    const material = new MeshStandardMaterial({
      map,
      roughnessMap,
      roughness: 1,
      metalness: 0,
      emissive: new Color(0xffffff),
      emissiveMap: lights,
      emissiveIntensity: 0.6,
    })
    const sun = { value: this.sunInView() }
    material.onBeforeCompile = (shader) => {
      shader.uniforms.sunView = sun
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 sunView;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // A little more colour: land tones and ocean blues separate
          // instead of reading as one flat olive-tan.
          float grey = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = max(mix(vec3(grey), diffuseColor.rgb, 1.25), 0.0);`,
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          // Depth: sunlight eases off from the subsolar point to the
          // terminator (on top of the usual cosine), so the day side isn't
          // flat and day fades into night gradually instead of at an edge
          // that sRGB output would otherwise make look abrupt.
          float sunHeight = dot(normal, sunView);
          float ease = 0.3 + 0.7 * smoothstep(-0.05, 0.8, sunHeight);
          reflectedLight.directDiffuse *= ease;
          reflectedLight.directSpecular *= ease;
          // Faint cool moonlight on the night side only, so it stays dark
          // but never darker than space around it (day side unaffected).
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.55, 0.66, 0.92) * 0.03
            * (1.0 - smoothstep(-0.25, 0.12, sunHeight));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          // Lights only on the true night side, fading out quickly past the
          // terminator (normal and sun in view space).
          totalEmissiveRadiance *= 1.0 - smoothstep(-0.2, -0.04, dot(normal, sunView));`,
        )
    }
    material.customProgramCacheKey = () => 'store-globe-earth-night-lights'
    return material
  }

  /** Wispy clouds: bright and faintly warm at the terminator by day, almost gone by night. */
  private cloudMaterial(map: Texture) {
    return new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: map }, sun: { value: this.sunInView() } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D map;
        uniform vec3 sun;
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          float alpha = texture2D(map, vUv).a;
          float light = dot(normalize(vNormal), sun);
          float day = smoothstep(-0.16, 0.32, light);
          vec3 dusk = vec3(1.0, 0.74, 0.52);
          vec3 noon = vec3(1.0, 0.99, 0.97);
          vec3 colour = mix(dusk, noon, smoothstep(0.02, 0.45, light)) * (0.45 + 0.75 * max(light, 0.0));
          gl_FragColor = vec4(colour, alpha * mix(0.06, 1.0, day));
          #include <colorspace_fragment>
        }`,
    })
  }

  private makeMoon() {
    const texture = new CanvasTexture(paintMoon())
    texture.colorSpace = SRGBColorSpace
    const moon = new Mesh(
      new SphereGeometry(1, 48, 32),
      new MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0, transparent: true, color: 0xd9d6cf }),
    )
    moon.rotation.set(0.2, -1.1, 0.1)
    moon.renderOrder = -1
    return moon
  }

  /**
   * Keep the Moon in the upper right, below the corner button and clear of
   * the Earth and its glow. On a tall phone view it moves nearer the edge;
   * where there's no clear spot at all, it isn't shown.
   */
  private placeMoon() {
    const halfHeight = Math.tan((this.camera.fov * Math.PI) / 360) * MOON_DEPTH
    const aspect = this.camera.aspect
    const x = aspect < 1 ? 0.84 : 0.74 // in half-widths
    // Distance from the centre, in half-heights, that clears the Earth's glow.
    const clear = Math.sqrt(Math.max(0, 0.92 ** 2 - (x * aspect) ** 2))
    const y = Math.max(0.5, clear)
    this.moonFits = y <= 0.64 // below the corner button
    this.moon.position.set(x * aspect * halfHeight, y * halfHeight, -MOON_DEPTH)
    this.moon.scale.setScalar(MOON_SCREEN_RADIUS * halfHeight * (aspect < 1 ? 0.85 : 1))
  }

  /** Only in the wide orbit view: it fades out as the camera comes down. */
  private updateMoon() {
    const fade = this.moonFits ? smoothstep(2.7, 3.7, this.camera.position.length()) : 0
    const material = this.moon.material as MeshStandardMaterial
    material.opacity = fade * 0.92
    this.moon.visible = fade > 0.01
  }

  private glowCanvas: HTMLCanvasElement | null = null

  private glowTexture() {
    if (!this.glowCanvas) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 64
      const context = canvas.getContext('2d')
      if (context) {
        const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
        gradient.addColorStop(0, 'rgba(255,255,255,1)')
        gradient.addColorStop(0.25, 'rgba(255,255,255,0.45)')
        gradient.addColorStop(1, 'rgba(255,255,255,0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, 64, 64)
      }
      this.glowCanvas = canvas
    }
    // A texture per sprite keeps disposal simple; the canvas is shared.
    return new CanvasTexture(this.glowCanvas)
  }

  private countLabel(count: number) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const context = canvas.getContext('2d')
    if (context) {
      context.fillStyle = 'rgba(12, 14, 19, 0.85)'
      context.beginPath()
      context.arc(48, 48, 40, 0, Math.PI * 2)
      context.fill()
      context.strokeStyle = 'rgba(255,255,255,0.7)'
      context.lineWidth = 3
      context.stroke()
      context.fillStyle = '#ffffff'
      context.font = '600 40px Inter, system-ui, sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(String(count), 48, 50)
    }
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
    sprite.scale.setScalar(0.045)
    return sprite
  }

  // ------------------------------------------------------------- cleanup

  private listen(target: EventTarget, type: string, handler: (event: Event) => void, options?: AddEventListenerOptions) {
    target.addEventListener(type, handler, options)
    this.cleanups.push(() => target.removeEventListener(type, handler, options))
  }

  /** Remove an object and free what it owns. Shared beacon geometries are kept until dispose(). */
  private disposeObject(object: Object3D, removeFromParent = true) {
    object.traverse((child) => {
      const mesh = child as Mesh
      if (mesh.geometry && !this.beaconGeometries.includes(mesh.geometry)) mesh.geometry.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      for (const material of materials) {
        texturesOf(material).forEach((texture) => texture.dispose())
        material.dispose()
      }
    })
    if (removeFromParent) object.removeFromParent()
  }
}

/** Every texture a material holds (maps, and textures in shader uniforms). */
function texturesOf(material: Material): Texture[] {
  const found: Texture[] = []
  for (const value of Object.values(material)) if (value instanceof Texture) found.push(value)
  const uniforms = (material as ShaderMaterial).uniforms
  if (uniforms) for (const { value } of Object.values(uniforms)) if (value instanceof Texture) found.push(value)
  return found
}
