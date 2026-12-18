import type { PreparedBox, Vec3 } from './geometry.js'

type Bounds = { min: Vec3; max: Vec3 }
type BoxEntry = { box: PreparedBox; order: number }
type Node = Bounds & ({ boxes: BoxEntry[] } | { left: Node; right: Node })

const leafSize = 4
const axes = [0, 1, 2] as const

function boxBounds({ boundsMin: min, boundsMax: max }: PreparedBox): Bounds {
  return { min, max }
}

function intersects(a: Bounds, b: Bounds) {
  return axes.every(axis => a.min[axis] <= b.max[axis] && a.max[axis] >= b.min[axis])
}

function build(entries: BoxEntry[]): Node {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const { box } of entries) {
    for (const axis of axes) {
      min[axis] = Math.min(min[axis], box.boundsMin[axis])
      max[axis] = Math.max(max[axis], box.boundsMax[axis])
    }
  }
  if (entries.length <= leafSize) return { min, max, boxes: entries }

  const extents = axes.map(axis => max[axis] - min[axis])
  const axis = extents[1] > extents[0] ? 1 : 0
  const splitAxis = extents[2] > extents[axis] ? 2 : axis
  const centre = (box: PreparedBox) => 0.5 * box.boundsMin[splitAxis] + 0.5 * box.boundsMax[splitAxis]
  entries.sort((a, b) => centre(a.box) - centre(b.box) || a.order - b.order)
  const middle = Math.floor(entries.length / 2)
  return { min, max, left: build(entries.slice(0, middle)), right: build(entries.slice(middle)) }
}

function collect(node: Node, bounds: Bounds, found: BoxEntry[]) {
  if (!intersects(node, bounds)) return
  if ('boxes' in node) {
    for (const entry of node.boxes) {
      if (intersects(boxBounds(entry.box), bounds)) found.push(entry)
    }
    return
  }
  collect(node.left, bounds, found)
  collect(node.right, bounds, found)
}

export function createSpatialIndex(boxes: readonly PreparedBox[]) {
  const root = boxes.length === 0 ? undefined : build(boxes.map((box, order) => ({ box, order })))
  return function query(start: Vec3, end: Vec3 = start): PreparedBox[] {
    if (!root) return []
    const min: Vec3 = [Math.min(start[0], end[0]), Math.min(start[1], end[1]), Math.min(start[2], end[2])]
    const max: Vec3 = [Math.max(start[0], end[0]), Math.max(start[1], end[1]), Math.max(start[2], end[2])]
    const found: BoxEntry[] = []
    collect(root, { min, max }, found)
    // Keep overlapping constraints in the caller's original box order.
    found.sort((a, b) => a.order - b.order)
    return found.map(entry => entry.box)
  }
}
