import type { Point } from '../navmesh/types'
import { checkWidthRoute, widthStart, WIDTH_PROFILES, WIDTH_RADII, WIDTH_STEPS } from './planar-width'

type Pair = [number, number]
type Segment = { corner: Pair; from: Pair; to: Pair }
export type DotsNavReplay = {
  unity: string
  trials: number
  rows: {
    step: number; width: number; radius: number; state: string; vertices: number
    updateP95Ms: number; queryP95Ms: number; segments: Segment[]
  }[]
}

export function dotsNavPoints(segments: readonly Segment[]): Point[] {
  const points: Point[] = []
  const add = ([x, z]: Pair) => points.push([x, 0, z])
  for (const [i, segment] of segments.entries()) {
    const { corner: [cx, cz], from, to } = segment
    if (i > 0) {
      const past = segments[i - 1].to
      const a = Math.atan2(past[1] - cz, past[0] - cx)
      const b = Math.atan2(from[1] - cz, from[0] - cx)
      const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a))
      const radius = Math.hypot(from[0] - cx, from[1] - cz)
      const steps = Math.ceil(Math.abs(delta) / (Math.PI / 36))
      if (Math.abs(Math.hypot(past[0] - cx, past[1] - cz) - radius) > .00001) {
        throw new Error('DotsNav arc endpoints disagree on the radius.')
      }
      for (let step = 0; step < steps; step++) {
        const angle = a + (step + .5) * delta / steps
        // Adjacent tangents meet outside the circle. Chords would cut the corner.
        const outward = radius / Math.cos(delta / (2 * steps))
        add([cx + outward * Math.cos(angle), cz + outward * Math.sin(angle)])
      }
    }
    add(from)
    add(to)
  }
  return points
}

export function readDotsNavReplay(replay: DotsNavReplay) {
  if (replay.rows.length !== WIDTH_STEPS.length * WIDTH_PROFILES.length) throw new Error('Incomplete DotsNav replay.')
  return replay.rows.map((row, i) => {
    const step = Math.floor(i / WIDTH_PROFILES.length)
    const profile = WIDTH_PROFILES[i % WIDTH_PROFILES.length]
    const radius = WIDTH_RADII[profile]
    if (row.step !== step || Math.abs(row.width - WIDTH_STEPS[step]) > .00001 || Math.abs(row.radius - radius) > .00001) {
      throw new Error('DotsNav result does not match the fixture.')
    }
    const points = dotsNavPoints(row.segments)
    const checked = checkWidthRoute(points, WIDTH_STEPS[step], radius, widthStart(step))
    return {
      step, profile, state: row.state, vertices: row.vertices, points,
      updateP95Ms: row.updateP95Ms, queryP95Ms: row.queryP95Ms,
      ...checked, valid: row.state === 'PathFound' && checked.valid
    }
  })
}
