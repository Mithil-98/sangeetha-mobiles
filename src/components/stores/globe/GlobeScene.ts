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
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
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
  latLngToVector,
  normalize,
  slerp,
  type Cluster,
  type Vec3,
} from '../../../utils/globeMath'
import { paintLandTexture } from './landTexture'

export type BeaconLevel = 'in' | 'low' | 'out' | null

export interface GlobeBeacon {
  key: string
  lat: number
  lng: number
  level: BeaconLevel
}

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
const ORBIT_DISTANCE = 3.75
const REGION_DISTANCE = 1.95
const STORE_DISTANCE = 1.42
const MIN_RADIUS = 1.12 // the camera never gets closer than this to the centre
const BEACON_LIFT = 0.05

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
  cancelable: boolean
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
  private insetRight = 0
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

    // Earth: bundled Natural Earth land painted on a canvas, lit from the camera.
    const texture = new CanvasTexture(paintLandTexture(2048))
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    this.earth = new Mesh(
      new SphereGeometry(1, 96, 64),
      new MeshStandardMaterial({ map: texture, roughness: 0.92, metalness: 0 }),
    )
    this.scene.add(this.earth)
    this.scene.add(this.atmosphere(), this.rim())

    this.scene.add(new AmbientLight(0xffffff, 1.1))
    const key = new DirectionalLight(0xfff4ec, 2.2)
    key.position.set(-2, 2.5, 3)
    this.camera.add(key) // the light follows the camera, so the side you see is always lit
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
    this.controls.maxDistance = 5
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
      this.stopIntro()
    })
    this.listen(canvas, 'pointerup', (event) => this.onPointerUp(event as PointerEvent))
    this.listen(canvas, 'wheel', () => this.stopIntro(), { passive: true })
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
    else this.fly(this.orbitPose(INDIA), 3600, { cancelable: true })
    this.updateRunning()
  }

  // ---------------------------------------------------------------- public

  setTooltip(element: HTMLElement | null) {
    this.tooltip = element
  }

  setReducedMotion(reduced: boolean) {
    this.reducedMotion = reduced
    if (reduced && this.flight) this.finishFlight()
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

  /** Reserve space on the right (for a panel over the globe), keeping the Earth centred in what is left. */
  setInsetRight(pixels: number) {
    this.insetRight = pixels
    this.resize()
  }

  setStores(beacons: GlobeBeacon[], stockMode: boolean) {
    this.data = beacons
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
      const angle = angleBetween(a, b)
      const duration = Math.min(2400, Math.max(1600, 1500 + angle * 2600))
      this.drawHopArc(a, b, duration)
      this.fly(to, duration, { bump: 0.25 + angle * 1.1 })
    } else {
      this.fly(to, 2100)
    }
  }

  orbit() {
    const from = this.currentPose()
    const facing = this.selectedKey ? from.target : from.dir
    this.fly(this.orbitPose(Math.hypot(...facing) > 0.01 ? facing : INDIA), 1400)
  }

  zoom(direction: 1 | -1) {
    const pose = this.currentPose()
    const target = new Vector3(...pose.target)
    const offset = this.camera.position.clone().sub(target)
    const length = Math.min(5, Math.max(0.3, offset.length() * (direction > 0 ? 0.72 : 1.38)))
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
    const textures = new Set<Texture>()
    this.scene.traverse((object) => {
      const mesh = object as Mesh
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
      for (const material of materials) {
        const map = (material as MeshBasicMaterial).map
        if (map) textures.add(map)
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
  }

  // ------------------------------------------------------------- the loop

  private updateRunning() {
    const shouldRun = !this.disposed && this.active && this.onScreen && document.visibilityState !== 'hidden'
    if (shouldRun === this.running) return
    this.running = shouldRun
    this.renderer.setAnimationLoop(shouldRun ? (time) => this.frame(time) : null)
  }

  private stop() {
    this.running = false
    this.renderer.setAnimationLoop(null)
  }

  private frame(time: number) {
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

  private fly(to: Pose, duration: number, options: { bump?: number; cancelable?: boolean } = {}) {
    if (this.reducedMotion || duration <= 0) {
      this.flight = null
      this.applyPose(to)
      this.controls.enabled = this.controls.enableRotate
      return
    }
    this.flight = {
      from: this.currentPose(),
      to,
      start: -1,
      duration,
      bump: options.bump ?? 0,
      cancelable: options.cancelable ?? false,
    }
    this.controls.enabled = false
  }

  private stepFlight(time: number) {
    const flight = this.flight
    if (!flight) return
    if (flight.start < 0) flight.start = time
    const raw = Math.min(1, (time - flight.start) / flight.duration)
    const t = easeInOutCubic(raw)
    const { from, to } = flight
    // The camera moves along a great circle at a height that never drops
    // below the lower of the two ends (plus a lift for long hops), so a
    // flight can never pass through the Earth.
    const dist = lerp(from.dist, to.dist, t) + flight.bump * Math.sin(Math.PI * t)
    const fromLength = Math.hypot(...from.target)
    const toLength = Math.hypot(...to.target)
    let target: Vec3
    if (fromLength > 0.01 && toLength > 0.01) {
      const [x, y, z] = slerp(from.target, to.target, t)
      const length = lerp(fromLength, toLength, t)
      target = [x * length, y * length, z * length]
    } else {
      target = [lerp(from.target[0], to.target[0], t), lerp(from.target[1], to.target[1], t), lerp(from.target[2], to.target[2], t)]
    }
    this.applyPose({ dir: slerp(from.dir, to.dir, t), dist, target })
    if (raw >= 1) this.finishFlight()
  }

  private finishFlight() {
    const flight = this.flight
    if (!flight) return
    this.flight = null
    this.applyPose(flight.to)
    this.controls.enabled = this.controls.enableRotate
    flight.onDone?.()
  }

  private stopIntro() {
    if (this.flight?.cancelable) {
      this.flight = null
      this.controls.enabled = this.controls.enableRotate
    }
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
    const inset = Math.min(this.insetRight, width * 0.6)
    if (inset > 0) this.camera.setViewOffset(width, height, inset / 2, 0, width, height)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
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
    // setFromCamera ignores the view offset, so unproject by hand.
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

  /** A soft glow outside the Earth's edge. */
  private atmosphere() {
    return new Mesh(
      new SphereGeometry(1.085, 64, 48),
      new ShaderMaterial({
        side: BackSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { glow: { value: new Color(0xffd9cf) } },
        vertexShader: `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 glow;
          varying vec3 vNormal;
          void main() {
            float intensity = pow(max(0.0, 0.72 + dot(vNormal, vec3(0.0, 0.0, 1.0))), 4.0);
            gl_FragColor = vec4(glow, 1.0) * intensity * 0.55;
          }`,
      }),
    )
  }

  /** A faint brand-red rim light on the Earth itself. */
  private rim() {
    return new Mesh(
      new SphereGeometry(1.003, 96, 64),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { tint: { value: new Color(BRAND_RED) } },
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
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            float fresnel = pow(1.0 - max(0.0, dot(vNormal, vView)), 3.5);
            gl_FragColor = vec4(tint * 1.6 + vec3(0.25), 1.0) * fresnel * 0.6;
          }`,
      }),
    )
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
        ;(material as MeshBasicMaterial).map?.dispose()
        material.dispose()
      }
    })
    if (removeFromParent) object.removeFromParent()
  }
}
