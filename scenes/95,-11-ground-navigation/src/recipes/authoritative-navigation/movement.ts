import type { Navigator, Point } from '../../navmesh/types'
import { rectDistance } from '../../procedural/clearance'

export type Box = { min: readonly number[]; max: readonly number[] }
export type Blockout = {
  floor: { min: readonly number[]; max: readonly number[]; y: number }
  boxes: readonly Box[]
  ignoreBelow?: number
  settings: { radius: number; height?: number }
}

export type BlockReason = 'goal-floor' | 'unreachable' | 'goal-snap' | 'unsafe-step'
export type MoveResult = { status: 'moving' } | { status: 'arrived' } | { status: 'blocked'; reason: BlockReason }

const speed = 3
const arrivalTolerance = 0.15
const floorTolerance = 0.001
export const defaultBodyHeight = 1.6

// For this flat blockout, the body is a vertical cylinder and its swept footprint is a capsule.
// The step-over threshold must agree with the policy used when cutting the bake.
export function canSweep(layout: Blockout, obstacles: readonly Box[], from: Point, to: Point) {
  const { floor, settings: { radius } } = layout
  if ([from, to].some(([x, y, z]) => ![x, y, z].every(Number.isFinite) ||
      y !== floor.y || x < floor.min[0] + radius || x > floor.max[0] - radius ||
      z < floor.min[1] + radius || z > floor.max[1] - radius)) return false

  const feet = floor.y
  const head = feet + (layout.settings.height ?? defaultBodyHeight)
  return !obstacles.some(({ min, max }) => min[1] < head && max[1] > feet &&
    max[1] >= feet + (layout.ignoreBelow ?? 0) &&
    rectDistance(from, to, [min[0], min[2], max[0], max[2]]) < radius)
}

function horizontalDistance(a: Point, b: Point) {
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

export function followRoute(layout: Blockout, points: readonly Point[], start: Point) {
  let position = start
  let waypoint = 0
  return {
    advance(dt: number, obstacles: readonly Box[]): { position: Point; result: MoveResult } {
      if (!Number.isFinite(dt) || dt <= 0) throw new RangeError('Movement requires a positive finite tick.')
      let budget = speed * dt
      while (waypoint < points.length && budget > 0) {
        const target = points[waypoint]
        const distance = horizontalDistance(position, target)
        const step = Math.min(budget, distance)
        const fraction = distance ? step / distance : 1
        const next: Point = [
          position[0] + (target[0] - position[0]) * fraction, layout.floor.y,
          position[2] + (target[2] - position[2]) * fraction
        ]
        if (!canSweep(layout, obstacles, position, next)) {
          return { position, result: { status: 'blocked', reason: 'unsafe-step' } }
        }
        position = next
        budget -= step
        if (step === distance) waypoint++
      }
      return { position, result: { status: waypoint === points.length ? 'arrived' : 'moving' } }
    }
  }
}
