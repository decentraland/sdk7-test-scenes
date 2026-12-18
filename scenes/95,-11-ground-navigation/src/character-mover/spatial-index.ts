import type { Vec3 } from './geometry.js'

type Bounds = { min: Vec3; max: Vec3 }
type Bounded = { boundsMin: Vec3; boundsMax: Vec3 }
type Entry<T> = { collider: T; order: number }
type Node<T> = Bounds & ({ entries: Entry<T>[] } | { left: Node<T>; right: Node<T> })

const leafSize = 4
const axes = [0, 1, 2] as const

function colliderBounds({ boundsMin: min, boundsMax: max }: Bounded): Bounds {
  return { min, max }
}

function intersects(a: Bounds, b: Bounds) {
  return axes.every(axis => a.min[axis] <= b.max[axis] && a.max[axis] >= b.min[axis])
}

function build<T extends Bounded>(entries: Entry<T>[]): Node<T> {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const { collider } of entries) {
    for (const axis of axes) {
      min[axis] = Math.min(min[axis], collider.boundsMin[axis])
      max[axis] = Math.max(max[axis], collider.boundsMax[axis])
    }
  }
  if (entries.length <= leafSize) return { min, max, entries }

  const extents = axes.map(axis => max[axis] - min[axis])
  const axis = extents[1] > extents[0] ? 1 : 0
  const splitAxis = extents[2] > extents[axis] ? 2 : axis
  const centre = (collider: Bounded) => 0.5 * collider.boundsMin[splitAxis] + 0.5 * collider.boundsMax[splitAxis]
  entries.sort((a, b) => centre(a.collider) - centre(b.collider) || a.order - b.order)
  const middle = Math.floor(entries.length / 2)
  return { min, max, left: build(entries.slice(0, middle)), right: build(entries.slice(middle)) }
}

function collect<T extends Bounded>(node: Node<T>, bounds: Bounds, found: Entry<T>[]) {
  if (!intersects(node, bounds)) return
  if ('entries' in node) {
    for (const entry of node.entries) {
      if (intersects(colliderBounds(entry.collider), bounds)) found.push(entry)
    }
    return
  }
  collect(node.left, bounds, found)
  collect(node.right, bounds, found)
}

export function createSpatialIndex<T extends Bounded>(colliders: readonly T[]) {
  const root = colliders.length === 0 ? undefined : build(colliders.map((collider, order) => ({ collider, order })))
  return function query(start: Vec3, end: Vec3 = start): T[] {
    if (!root) return []
    const min: Vec3 = [Math.min(start[0], end[0]), Math.min(start[1], end[1]), Math.min(start[2], end[2])]
    const max: Vec3 = [Math.max(start[0], end[0]), Math.max(start[1], end[1]), Math.max(start[2], end[2])]
    const found: Entry<T>[] = []
    collect(root, { min, max }, found)
    // Keep overlapping constraints in the caller's original order.
    found.sort((a, b) => a.order - b.order)
    return found.map(entry => entry.collider)
  }
}
