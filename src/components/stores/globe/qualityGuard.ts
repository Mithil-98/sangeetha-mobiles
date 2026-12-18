/**
 * Keeps the globe responsive on slow laptops and phones. It watches a
 * rolling average of frame times and, when the frame rate stays under the
 * target, steps the quality down one level at a time (it never steps back
 * up, so it can't flicker between levels):
 *
 *   0  full quality
 *   1  pixel ratio capped at 1.5
 *   2  pixel ratio 1, half the stars, no contrails
 *   3  no clouds, aurora or satellites either
 */

export const MAX_QUALITY_LEVEL = 3

const WINDOW = 90 // frames in the rolling average
const WARM_UP = 60 // frames ignored after start or a pause (shaders compiling, textures uploading)
const SETTLE = 120 // frames to wait after a change before judging again
const TARGET_FPS = 25

export class QualityGuard {
  level = 0
  /** Set to a level to stop automatic changes (for development checks). */
  locked: number | null = null
  private times: number[] = []
  private skip = WARM_UP

  /** Call after a pause (hidden tab, off screen): the first frames back don't count. */
  reset() {
    this.times = []
    this.skip = WARM_UP
  }

  /** Feed one frame's duration; returns the new level when it changes, else null. */
  sample(deltaMs: number): number | null {
    if (this.locked !== null) {
      if (this.level === this.locked) return null
      this.level = this.locked
      return this.level
    }
    if (this.level >= MAX_QUALITY_LEVEL || deltaMs <= 0) return null
    if (this.skip > 0) {
      this.skip--
      return null
    }
    if (deltaMs > 250) return null // a hitch (tab switch, GC), not the steady frame rate
    this.times.push(deltaMs)
    if (this.times.length > WINDOW) this.times.shift()
    if (this.times.length < WINDOW) return null
    const average = this.times.reduce((sum, t) => sum + t, 0) / this.times.length
    if (1000 / average >= TARGET_FPS) return null
    this.level++
    this.times = []
    this.skip = SETTLE
    return this.level
  }

  get averageFps(): number | null {
    if (this.times.length === 0) return null
    return 1000 / (this.times.reduce((sum, t) => sum + t, 0) / this.times.length)
  }
}
