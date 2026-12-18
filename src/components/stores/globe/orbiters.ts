import {
  AdditiveBlending,
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three'
import { smoothstep } from './noise'

/**
 * A few tiny satellites on high, slow, tilted orbits, and now and then a
 * faint ring of light spreading out over a store hub. Decoration only:
 * shown in the wide view, gone as the camera comes down to a store, and
 * frozen under reduced motion.
 */

interface Satellite {
  body: Group
  radius: number
  speed: number // radians per second
  angle: number
  axis: Vector3 // orbit normal
  start: Vector3 // where angle 0 is
}

interface Pulse {
  mesh: Mesh
  material: MeshBasicMaterial
  age: number // seconds; < 0 means idle
}

const ORBITS: [radius: number, inclination: number, node: number, speed: number, angle: number][] = [
  [1.42, 0.9, 0.3, 0.05, 0.4],
  [1.55, -0.45, 1.9, 0.038, 2.4],
  [1.68, 1.35, 3.4, 0.031, 4.2],
  [1.8, 0.2, 5.1, 0.026, 1.1],
]
const PULSE_SECONDS = 2.6
const PULSE_EVERY = 4.5 // seconds between pulses, on average

export class Orbiters {
  readonly group = new Group()
  private satellites: Satellite[] = []
  private pulses: Pulse[] = []
  private hubs: Vector3[] = []
  private nextPulse = 2
  private hubIndex = 0
  private bodyGeometry = new BoxGeometry(0.007, 0.005, 0.009)
  private panelGeometry = new BoxGeometry(0.03, 0.0006, 0.008)
  private ringGeometry = new RingGeometry(0.92, 1, 48)
  private bodyMaterial = new MeshStandardMaterial({ color: 0xd8dde6, metalness: 0.6, roughness: 0.35 })
  private panelMaterial = new MeshStandardMaterial({ color: 0x2a4a8a, metalness: 0.3, roughness: 0.4, emissive: 0x0a1630 })
  private work = new Vector3()
  private quaternion = new Quaternion()

  constructor() {
    for (const [radius, inclination, node, speed, angle] of ORBITS) {
      const axis = new Vector3(0, 1, 0).applyAxisAngle(new Vector3(1, 0, 0), inclination).applyAxisAngle(new Vector3(0, 1, 0), node)
      const start = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), node)
      start.addScaledVector(axis, -start.dot(axis)).normalize()
      const body = new Group()
      body.add(new Mesh(this.bodyGeometry, this.bodyMaterial), new Mesh(this.panelGeometry, this.panelMaterial))
      this.group.add(body)
      this.satellites.push({ body, radius, speed, angle, axis, start })
    }
    for (let i = 0; i < 2; i++) {
      const material = new MeshBasicMaterial({
        color: 0x9fdcff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      })
      const mesh = new Mesh(this.ringGeometry, material)
      mesh.visible = false
      this.group.add(mesh)
      this.pulses.push({ mesh, material, age: -1 })
    }
    this.place()
  }

  /** Where pulses may appear: one point per store hub (city). */
  setHubs(points: Vector3[]) {
    this.hubs = points
  }

  setEnabled(enabled: boolean) {
    this.group.visible = enabled
  }

  /** Advance by `seconds` (0 freezes everything) and fade by camera distance. */
  update(seconds: number, cameraDistance: number, enabled: boolean) {
    const fade = smoothstep(2.2, 3.2, cameraDistance)
    this.group.visible = enabled && fade > 0.01
    if (!this.group.visible) return
    if (seconds > 0) {
      for (const satellite of this.satellites) satellite.angle += satellite.speed * seconds
      this.place()
      this.nextPulse -= seconds
      if (this.nextPulse <= 0 && this.hubs.length > 0) {
        const idle = this.pulses.find((pulse) => pulse.age < 0)
        if (idle) {
          const hub = this.hubs[this.hubIndex++ % this.hubs.length]
          idle.mesh.position.copy(hub).multiplyScalar(1.004)
          idle.mesh.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), hub.clone().normalize())
          idle.age = 0
          idle.mesh.visible = true
        }
        this.nextPulse = PULSE_EVERY * (0.7 + 0.6 * ((this.hubIndex * 0.618) % 1))
      }
    }
    for (const pulse of this.pulses) {
      if (pulse.age < 0) continue
      pulse.age += seconds
      const t = pulse.age / PULSE_SECONDS
      if (t >= 1) {
        pulse.age = -1
        pulse.mesh.visible = false
        continue
      }
      pulse.mesh.scale.setScalar(0.01 + t * 0.07)
      pulse.material.opacity = (1 - t) * (1 - t) * 0.55 * fade
    }
  }

  private place() {
    for (const satellite of this.satellites) {
      this.quaternion.setFromAxisAngle(satellite.axis, satellite.angle)
      this.work.copy(satellite.start).applyQuaternion(this.quaternion)
      satellite.body.position.copy(this.work).multiplyScalar(satellite.radius)
      // Panels across the direction of travel, body facing the Earth.
      satellite.body.up.copy(satellite.axis)
      satellite.body.lookAt(0, 0, 0)
    }
  }

  dispose() {
    this.group.removeFromParent()
    this.bodyGeometry.dispose()
    this.panelGeometry.dispose()
    this.ringGeometry.dispose()
    this.bodyMaterial.dispose()
    this.panelMaterial.dispose()
    this.pulses.forEach((pulse) => pulse.material.dispose())
  }
}
