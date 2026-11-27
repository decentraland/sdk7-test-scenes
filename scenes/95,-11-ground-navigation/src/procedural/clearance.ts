import type { Point } from '../navmesh/types'

export type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

function pointSegmentDistance(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0], dz = b[2] - a[2]
  const lengthSquared = dx * dx + dz * dz
  const t = lengthSquared ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / lengthSquared)) : 0
  return Math.hypot(x - (a[0] + t * dx), z - (a[2] + t * dz))
}

export function rectDistance(a: Point, b: Point, [x0, z0, x1, z1]: Rect) {
  const xs = [a[0], b[0] - a[0], x0, x1]
  const zs = [a[2], b[2] - a[2], z0, z1]
  let enter = 0, exit = 1
  for (const [origin, delta, lo, hi] of [xs, zs]) {
    if (delta === 0) {
      if (origin < lo || origin > hi) enter = Infinity
    } else {
      const first = (lo - origin) / delta, second = (hi - origin) / delta
      enter = Math.max(enter, Math.min(first, second))
      exit = Math.min(exit, Math.max(first, second))
    }
  }
  if (enter <= exit) return 0
  return Math.min(
    ...[a, b].map(([x, , z]) => Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0))),
    ...([[x0, z0], [x0, z1], [x1, z0], [x1, z1]].map(([x, z]) => pointSegmentDistance(x, z, a, b)))
  )
}
