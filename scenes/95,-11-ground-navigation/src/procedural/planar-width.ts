import type { Point } from '../navmesh/types'
import { slabSurface } from './layout'

export const WIDTH_STEPS = [1.5, .9, .5, 1.5] as const
export const WIDTH_RADII = { scout: .3, heavy: .55 } as const
export const WIDTH_PROFILES = ['scout', 'heavy'] as const
export type WidthProfile = keyof typeof WIDTH_RADII
export type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

export const WIDTH_BOUNDS: Rect = [0, 0, 16, 12]
export const WIDTH_ISLAND: Rect = [5, 4, 11, 8.5]
export const WIDTH_START: Point = [2, 0, 10]
export const WIDTH_GOAL: Point = [14, 0, 10]
export const WIDTH_MOVED: Point = [4, 0, 10]
export const widthStart = (step: number) => step === 0 ? WIDTH_START : WIDTH_MOVED

export function widthLeaf(width: number): Rect {
  return [7, WIDTH_ISLAND[3] + width, 9, WIDTH_BOUNDS[3]]
}

export function widthSurfaces(width?: number) {
  const leaf = width === undefined ? undefined : widthLeaf(width)
  const rects: Rect[] = [
    [0, 0, 5, 12], [11, 0, 16, 12], [5, 0, 11, 4],
    ...(leaf ? [
      [5, 8.5, leaf[0], 12], [leaf[0], 8.5, leaf[2], leaf[1]], [leaf[2], 8.5, 11, 12]
    ] as const : [[5, 8.5, 11, 12]] as const)
  ]
  return rects.map(([x0, z0, x1, z1]) => slabSurface({ x0, z0, x1, z1, y0: 0, y1: 0 }))
}

function pointSegmentDistance(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0], dz = b[2] - a[2]
  const lengthSquared = dx * dx + dz * dz
  const t = lengthSquared ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / lengthSquared)) : 0
  return Math.hypot(x - (a[0] + t * dx), z - (a[2] + t * dz))
}

function rectDistance(a: Point, b: Point, [x0, z0, x1, z1]: Rect) {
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

export function checkWidthRoute(points: readonly Point[], width: number, radius: number, start: Point) {
  const [left, bottom, right, top] = WIDTH_BOUNDS
  let clearance = Infinity
  for (const [x, , z] of points) {
    clearance = Math.min(clearance, x - left, right - x, z - bottom, top - z)
  }
  let lane: 'short' | 'detour' | undefined
  let length = 0
  const island = WIDTH_ISLAND
  const leaf = widthLeaf(width)
  if (points.length === 1) clearance = Math.min(clearance, rectDistance(points[0], points[0], island), rectDistance(points[0], points[0], leaf))
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    clearance = Math.min(clearance, rectDistance(a, b, island), rectDistance(a, b, leaf))
    length += Math.hypot(b[0] - a[0], b[2] - a[2])
    if (a[0] < 8 && b[0] >= 8) {
      const z = a[2] + (b[2] - a[2]) * (8 - a[0]) / (b[0] - a[0])
      lane = z > WIDTH_ISLAND[3] ? 'short' : 'detour'
    }
  }
  const near = (p: Point | undefined, q: Point) => !!p && Math.hypot(p[0] - q[0], p[2] - q[2]) < .001
  const valid = !!lane && near(points[0], start) && near(points[points.length - 1], WIDTH_GOAL) && clearance + .00001 >= radius
  return { valid, lane, clearance, length }
}

export function widthInput() {
  return {
    bounds: WIDTH_BOUNDS, island: WIDTH_ISLAND,
    steps: WIDTH_STEPS.map((width, step) => {
      const start = widthStart(step)
      return {
        width, leaf: widthLeaf(width), start: [start[0], start[2]], goal: [WIDTH_GOAL[0], WIDTH_GOAL[2]],
        radii: WIDTH_PROFILES.map((profile) => WIDTH_RADII[profile])
      }
    })
  }
}
