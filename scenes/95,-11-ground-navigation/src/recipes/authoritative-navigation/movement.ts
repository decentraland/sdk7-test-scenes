import { createCharacterMover } from '../../character-mover/index'
import type { Navigator, Point } from '../../navmesh/types'
import { rectDistance, type Rect } from '../../procedural/clearance'

/** Bounds before an optional XZ rotation around the box centre, in radians. */
export type Box = { min: readonly number[]; max: readonly number[]; yaw?: number }
export type Blockout = {
  floor: { min: readonly number[]; max: readonly number[]; y: number }
  boxes: readonly Box[]
  ignoreBelow?: number
  settings: { radius: number; height?: number }
}

export type BlockReason = 'goal-floor' | 'unreachable' | 'goal-snap' | 'unsafe-step' | 'no-progress' |
  'repair-queue-full' | 'repair-timeout' | 'repair-error' | 'cancelled'
export type MoveResult = { status: 'moving' } | { status: 'arrived' } | { status: 'blocked'; reason: BlockReason }

const speed = 3
const arrivalTolerance = 0.15
const floorTolerance = 0.001
export const defaultBodyHeight = 1.6

export function blocksBody(layout: Blockout, { min, max }: Box) {
  const feet = layout.floor.y
  const head = feet + (layout.settings.height ?? defaultBodyHeight)
  return min[1] < head && max[1] > feet && max[1] >= feet + (layout.ignoreBelow ?? 0)
}

export function rotateAboutBox([x, y, z]: Point, { min, max }: Box, yaw: number): Point {
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2
  const dx = x - cx, dz = z - cz
  const cos = Math.cos(yaw), sin = Math.sin(yaw)
  return [cx + dx * cos - dz * sin, y, cz + dx * sin + dz * cos]
}

export function boxBounds({ min, max, yaw }: Box): Rect {
  if (!yaw) return [min[0], min[2], max[0], max[2]]
  const hx = (max[0] - min[0]) / 2, hz = (max[2] - min[2]) / 2
  const cx = min[0] + hx, cz = min[2] + hz
  const cos = Math.abs(Math.cos(yaw)), sin = Math.abs(Math.sin(yaw))
  const x = hx * cos + hz * sin, z = hx * sin + hz * cos
  return [cx - x, cz - z, cx + x, cz + z]
}

function insideFloor(layout: Blockout, [x, y, z]: Point) {
  const { floor, settings: { radius } } = layout
  return Number.isFinite(x) && Number.isFinite(z) && y === floor.y &&
    x >= floor.min[0] + radius && x <= floor.max[0] - radius &&
    z >= floor.min[1] + radius && z <= floor.max[1] - radius
}

// Configuration-space check used by the flat blockout planners.
export function canSweep(layout: Blockout, obstacles: readonly Box[], from: Point, to: Point) {
  if (!insideFloor(layout, from) || !insideFloor(layout, to)) return false
  return !obstacles.some((box) => {
    if (!blocksBody(layout, box)) return false
    const start = box.yaw ? rotateAboutBox(from, box, -box.yaw) : from
    const end = box.yaw ? rotateAboutBox(to, box, -box.yaw) : to
    return rectDistance(start, end, [box.min[0], box.min[2], box.max[0], box.max[2]]) < layout.settings.radius
  })
}

export function horizontalDistance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[2] - b[2])
}

type RouteRequest = { points: Point[] } | { status: 'blocked'; reason: BlockReason }

export function requestRoute(navigation: Navigator, floor: Blockout['floor'], from: Point, goal: Point): RouteRequest {
  if (!goal.every(Number.isFinite) || Math.abs(goal[1] - floor.y) > floorTolerance) {
    return { status: 'blocked', reason: 'goal-floor' }
  }
  const route = navigation.route(from, goal)
  const end = route.points[route.points.length - 1]
  if (route.status !== 'complete' || !end) return { status: 'blocked', reason: 'unreachable' }
  if (horizontalDistance(end, goal) > arrivalTolerance) return { status: 'blocked', reason: 'goal-snap' }
  // Rasterization may put navmesh vertices a fraction above the physical flat floor.
  return { points: route.points.map(([x, , z]) => [x, floor.y, z]) }
}

export type AcceptMove = (from: Point, to: Point) => boolean

export function followRoute(layout: Blockout, points: readonly Point[], start: Point) {
  let position = start
  let waypoint = 0
  const { radius, height = defaultBodyHeight } = layout.settings
  const mover = createCharacterMover({ radius, height }, [])
  return {
    remaining: () => points.slice(waypoint),
    advance(dt: number, obstacles: readonly Box[], acceptMove?: AcceptMove): { position: Point; result: MoveResult } {
      if (!Number.isFinite(dt) || dt <= 0) throw new RangeError('Movement requires a positive finite tick.')
      mover.setMovingColliders(obstacles.filter(box => blocksBody(layout, box)).map(({ min, max, yaw }) => ({
        min: [min[0], min[1], min[2]], max: [max[0], max[1], max[2]], yaw
      })))
      let budget = speed * dt
      while (waypoint < points.length && budget > 0) {
        const target = points[waypoint]
        const distance = horizontalDistance(position, target)
        const step = Math.min(budget, distance)
        const fraction = distance ? step / distance : 1
        const next: Point = step === distance ? target : [
          position[0] + (target[0] - position[0]) * fraction, layout.floor.y,
          position[2] + (target[2] - position[2]) * fraction
        ]
        if (!insideFloor(layout, position) || !insideFloor(layout, next) ||
            mover.cast(position, [next[0] - position[0], 0, next[2] - position[2]])) {
          return { position, result: { status: 'blocked', reason: 'unsafe-step' } }
        }
        if (step > 0 && acceptMove && !acceptMove(position, next)) return { position, result: { status: 'moving' } }
        position = next
        budget -= step
        if (step === distance) waypoint++
      }
      return { position, result: { status: waypoint === points.length ? 'arrived' : 'moving' } }
    }
  }
}
