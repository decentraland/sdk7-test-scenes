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

function entryBounds(entries: readonly Entry<Bounded>[]): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const { collider } of entries) {
    for (const axis of axes) {
      min[axis] = Math.min(min[axis], collider.boundsMin[axis])
      max[axis] = Math.max(max[axis], collider.boundsMax[axis])
    }
  }
  return { min, max }
}

function build<T extends Bounded>(entries: Entry<T>[]): Node<T> {
  const { min, max } = entryBounds(entries)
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

function queryTree<T extends Bounded>(root: Node<T> | undefined) {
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

export function createSpatialIndex<T extends Bounded>(colliders: readonly T[]) {
  return queryTree(colliders.length ? build(colliders.map((collider, order) => ({ collider, order }))) : undefined)
}

/** Fixed slots, with only the changed leaf and its ancestors refit after each replacement. */
export function createRefittableSpatialIndex<T extends Bounded>(colliders: readonly T[]) {
  type Branch = { node: Node<T>; parent?: Branch }
  const entries = colliders.map((collider, order) => ({ collider, order }))
  const root = entries.length ? build(entries.slice()) : undefined
  const leaves: Branch[] = []

  function recordLeaves(node: Node<T>, parent?: Branch) {
    const branch = { node, parent }
    if ('entries' in node) {
      for (const { order } of node.entries) leaves[order] = branch
    } else {
      recordLeaves(node.left, branch)
      recordLeaves(node.right, branch)
    }
  }
  if (root) recordLeaves(root)

  function update(slot: number, collider: T) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= entries.length) {
      throw new RangeError('Moving collider slot is outside the index')
    }
    entries[slot].collider = collider
    for (let branch: Branch | undefined = leaves[slot]; branch; branch = branch.parent) {
      const { node } = branch
      if ('entries' in node) {
        const { min, max } = entryBounds(node.entries)
        node.min = min
        node.max = max
      } else {
        const { left, right } = node
        node.min = [Math.min(left.min[0], right.min[0]), Math.min(left.min[1], right.min[1]), Math.min(left.min[2], right.min[2])]
        node.max = [Math.max(left.max[0], right.max[0]), Math.max(left.max[1], right.max[1]), Math.max(left.max[2], right.max[2])]
      }
    }
  }

  return { query: queryTree(root), update }
}
