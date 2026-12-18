import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three'
import { latLngToVector } from '../../../utils/globeMath'
import { smoothstep } from './noise'

/**
 * Aurora borealis and australis: a ribbon of light round each magnetic
 * pole, green at its foot and violet at the top, rippling slowly in the
 * shader. Brightest on the night side, faint by day, gone as the camera
 * comes down towards India, and still under reduced motion.
 */

const SEGMENTS = 160
const OVAL_RADIUS = 0.37 // radians from the magnetic pole (~21 deg): the auroral oval
const FOOT = 1.012
const TOP = 1.07

function ovalGeometry(poleLat: number, poleLng: number) {
  const centre = new Vector3(...latLngToVector(poleLat, poleLng))
  const e1 = new Vector3(0, 1, 0).cross(centre).normalize()
  const e2 = centre.clone().cross(e1).normalize()
  const positions: number[] = []
  const uvs: number[] = []
  for (let i = 0; i <= SEGMENTS; i++) {
    const theta = (i / SEGMENTS) * Math.PI * 2
    // A slightly uneven oval, wider on the night side of the pole.
    const r = OVAL_RADIUS * (1 + 0.12 * Math.sin(theta * 2 + 0.7) + 0.05 * Math.sin(theta * 5))
    const dir = centre
      .clone()
      .multiplyScalar(Math.cos(r))
      .addScaledVector(e1, Math.sin(r) * Math.cos(theta))
      .addScaledVector(e2, Math.sin(r) * Math.sin(theta))
      .normalize()
    positions.push(...dir.clone().multiplyScalar(FOOT).toArray(), ...dir.clone().multiplyScalar(TOP).toArray())
    uvs.push(i / SEGMENTS, 0, i / SEGMENTS, 1)
  }
  const index: number[] = []
  for (let i = 0; i < SEGMENTS; i++) {
    const a = i * 2
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  return geometry
}

export class Aurora {
  readonly meshes: Mesh[]
  private material: ShaderMaterial

  constructor(sunView: Vector3) {
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, sun: { value: sunView }, opacity: { value: 1 } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform float time;
        uniform vec3 sun;
        uniform float opacity;
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          float u = vUv.x * 6.2831853;
          // Curtains: a few drifting folds, brighter in bands.
          float folds = 0.55 + 0.45 * sin(u * 9.0 + time * 0.35 + sin(u * 3.0 - time * 0.2) * 2.0);
          folds *= 0.6 + 0.4 * sin(u * 23.0 - time * 0.6);
          float foot = smoothstep(0.0, 0.12, vUv.y);
          float fade = pow(1.0 - vUv.y, 1.6);
          float night = 1.0 - smoothstep(-0.25, 0.2, dot(normalize(vNormal), sun));
          vec3 green = vec3(0.25, 1.0, 0.55);
          vec3 violet = vec3(0.65, 0.35, 1.0);
          vec3 colour = mix(green, violet, smoothstep(0.35, 1.0, vUv.y));
          float alpha = folds * foot * fade * (0.18 + 0.82 * night) * 0.55 * opacity;
          gl_FragColor = vec4(colour * alpha, alpha);
          #include <colorspace_fragment>
        }`,
    })
    // Geomagnetic poles (approximate).
    this.meshes = [new Mesh(ovalGeometry(80.7, -72.7), this.material), new Mesh(ovalGeometry(-80.7, 107.3), this.material)]
    this.meshes.forEach((mesh) => (mesh.renderOrder = 2))
  }

  update(seconds: number, cameraDistance: number, enabled: boolean) {
    const fade = smoothstep(2.0, 3.0, cameraDistance)
    const visible = enabled && fade > 0.01
    this.meshes.forEach((mesh) => (mesh.visible = visible))
    this.material.uniforms.opacity.value = fade
    this.material.uniforms.time.value += seconds
  }

  dispose() {
    this.meshes.forEach((mesh) => {
      mesh.removeFromParent()
      mesh.geometry.dispose()
    })
    this.material.dispose()
  }
}
