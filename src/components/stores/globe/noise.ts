/**
 * Small, seeded noise for the globe's procedural textures (clouds, land
 * tone). Everything is generated in the browser: no images are downloaded.
 */

/** A fast seeded random generator, so every visit paints the same Earth. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * Fractal value noise, 0..1, that wraps left-to-right (so a texture round a
 * sphere has no seam at the date line). `cellsX` is the coarsest grid width;
 * each octave doubles it and halves its weight.
 */
export function wrappingNoise(width: number, height: number, options: { seed: number; octaves: number; cellsX: number }) {
  const { seed, octaves, cellsX } = options
  const random = seededRandom(seed)
  const out = new Float32Array(width * height)
  let amplitude = 1
  let total = 0
  for (let octave = 0; octave < octaves; octave++) {
    const gx = cellsX << octave
    const gy = Math.max(2, (cellsX << octave) >> 1)
    const grid = new Float32Array(gx * (gy + 1))
    for (let i = 0; i < grid.length; i++) grid[i] = random()
    for (let y = 0; y < height; y++) {
      const fy = (y / height) * gy
      const y0 = Math.floor(fy)
      const ty = smooth(fy - y0)
      const row0 = y0 * gx
      const row1 = Math.min(gy, y0 + 1) * gx
      for (let x = 0; x < width; x++) {
        const fx = (x / width) * gx
        const x0 = Math.floor(fx)
        const x1 = (x0 + 1) % gx
        const tx = smooth(fx - x0)
        const top = grid[row0 + x0] + (grid[row0 + x1] - grid[row0 + x0]) * tx
        const bottom = grid[row1 + x0] + (grid[row1 + x1] - grid[row1 + x0]) * tx
        out[y * width + x] += (top + (bottom - top) * ty) * amplitude
      }
    }
    total += amplitude
    amplitude *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

export const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}
