import type { Point } from '../../arena'
import { createCharacterMover, type StaticBox } from '../../character-mover/index'
import type { TraversalShape } from '../types'

export const BOT_RADIUS = 0.25
export const BOT_HEIGHT = 1.8
const EPSILON = 1e-6

export function interpolate(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

export function advance(a: Point, b: Point, remaining: number): Point {
  const distance = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  if (distance <= remaining) return b
  return interpolate(a, b, remaining / distance)
}

function surfaceHeight(shape: TraversalShape) {
  return shape.center[1] + shape.size[1] / 2
}

export function supports(shape: TraversalShape, feet: Point, radius = BOT_RADIUS): boolean {
  return shape.kind === 'surface' &&
    Math.abs(feet[1] - surfaceHeight(shape)) < EPSILON &&
    Math.abs(feet[0] - shape.center[0]) + radius <= shape.size[0] / 2 + EPSILON &&
    Math.abs(feet[2] - shape.center[2]) + radius <= shape.size[2] / 2 + EPSILON
}

export function coversFootprint(shapes: readonly TraversalShape[], [x, y, z]: Point, radius = BOT_RADIUS) {
  const pads = shapes.filter((part) => part.kind === 'surface' && Math.abs(surfaceHeight(part) - y) <= EPSILON)
    .map(({ center, size }) => ({
      left: center[0] - size[0] / 2, right: center[0] + size[0] / 2,
      near: center[2] - size[2] / 2, far: center[2] + size[2] / 2
    }))
  const cuts = [x - radius, x + radius, ...pads.flatMap(({ left, right }) => [left, right])
    .filter((edge) => edge > x - radius && edge < x + radius)].sort((a, b) => a - b)
  for (let i = 1; i < cuts.length; i++) {
    const left = cuts[i - 1]
    const right = cuts[i]
    if (right - left <= EPSILON) continue
    const center = (left + right) / 2
    const nearestX = Math.min(right, Math.max(left, x))
    const halfDepth = Math.sqrt(Math.max(0, radius ** 2 - (nearestX - x) ** 2))
    let supportedUntil = z - halfDepth
    for (const pad of pads.filter((rect) => rect.left <= center && center <= rect.right)
      .sort((a, b) => a.near - b.near)) {
      if (pad.near > supportedUntil + EPSILON) break
      supportedUntil = Math.max(supportedUntil, pad.far)
    }
    if (supportedUntil < z + halfDepth - EPSILON) return false
  }
  return true
}

export function touchesGrip(point: Point, shape: TraversalShape) {
  return point.every((value, axis) => Math.abs(value - shape.center[axis]) <= shape.size[axis] / 2 + EPSILON)
}

export function traversalBox(shape: TraversalShape): StaticBox & { id: string } {
  const [x, y, z] = shape.center
  const [w, h, d] = shape.size
  return {
    id: shape.id,
    min: [x - w / 2, y - h / 2, z - d / 2],
    max: [x + w / 2, y + h / 2, z + d / 2],
    yaw: -(shape.yawDegrees ?? 0) * Math.PI / 180
  }
}

export function capsuleHits(start: Point, end: Point, shape: TraversalShape, radius = BOT_RADIUS, height = BOT_HEIGHT) {
  const mover = createCharacterMover({ radius, height }, [traversalBox(shape)])
  return mover.cast(start, [end[0] - start[0], end[1] - start[1], end[2] - start[2]]) !== undefined
}

export function hasBoxSupport(shape: TraversalShape, point: Point, radius: number, height: number) {
  const mover = createCharacterMover({ radius, height }, [traversalBox(shape)])
  const hit = mover.cast(point, [0, -0.02, 0])
  return hit?.kind === 'hit' && hit.normal[1] >= Math.SQRT1_2
}
