import type { Point } from '../../navmesh/types'
import { blocksBody, boxBounds, canSweep, horizontalDistance, rotateAboutBox, type Blockout, type Box } from './movement'

const maxDistance = 8
const detourMargin = 2
const maxLocalBoxes = 12
const maxEdgeChecks = 1024
const roundCornerTangent = Math.SQRT2 - 1

type Footprint = { minX: number; minZ: number; maxX: number; maxZ: number }

// Two intersections of tangents approximate each rounded corner of the body's
// configuration-space obstacle. canSweep remains the authority for every edge.
function cornerCandidates({ minX, minZ, maxX, maxZ }: Footprint, y: number, radius: number): Point[] {
  const tangent = radius * roundCornerTangent
  const points: Point[] = []
  for (const [x, xSign] of [[minX, -1], [maxX, 1]]) {
    for (const [z, zSign] of [[minZ, -1], [maxZ, 1]]) {
      points.push([x + xSign * radius, y, z + zSign * tangent])
      points.push([x + xSign * tangent, y, z + zSign * radius])
    }
  }
  return points
}

/**
 * Search a small visibility graph from current box colliders. Every accepted
 * segment passes the same sweep as movement. A rejected search can also mean
 * the detour lies outside the window, candidate set or search budget.
 */
export function findVectorRepair(layout: Blockout, obstacles: readonly Box[], from: Point, goal: Point): Point[] | undefined {
  const { floor, settings: { radius } } = layout
  if (!from.every(Number.isFinite) || !goal.every(Number.isFinite) ||
      from[1] !== floor.y || goal[1] !== floor.y || horizontalDistance(from, goal) > maxDistance) return

  const minX = Math.max(floor.min[0] + radius, Math.min(from[0], goal[0]) - detourMargin)
  const minZ = Math.max(floor.min[1] + radius, Math.min(from[2], goal[2]) - detourMargin)
  const maxX = Math.min(floor.max[0] - radius, Math.max(from[0], goal[0]) + detourMargin)
  const maxZ = Math.min(floor.max[1] - radius, Math.max(from[2], goal[2]) + detourMargin)
  const inside = ([x, , z]: Point) => minX <= x && x <= maxX && minZ <= z && z <= maxZ
  if (!inside(from) || !inside(goal)) return

  // Keep the entire footprint when it could touch a sweep whose centre stays
  // inside the local window. The same convex window contains all graph edges.
  const padding = radius + 0.001
  const local: { footprint: Footprint; box: Box }[] = []
  for (const box of obstacles) {
    const [x0, z0, x1, z1] = boxBounds(box)
    const footprint = { minX: box.min[0], minZ: box.min[2], maxX: box.max[0], maxZ: box.max[2] }
    if (x0 > maxX + padding || x1 < minX - padding || z0 > maxZ + padding || z1 < minZ - padding ||
        !blocksBody(layout, box)) continue
    local.push({ footprint, box })
    if (local.length > maxLocalBoxes) return
  }
  local.sort(({ footprint: a }, { footprint: b }) =>
    a.minX - b.minX || a.minZ - b.minZ || a.maxX - b.maxX || a.maxZ - b.maxZ)
  const blockers = local.map(({ box }) => box)
  const visible = (a: Point, b: Point) => canSweep(layout, blockers, a, b)
  if (!visible(from, from) || !visible(goal, goal)) return

  const points = [from, goal]
  const seen = new Set(points.map((point) => point.join(',')))
  const candidates: Point[] = [[minX, floor.y, minZ], [minX, floor.y, maxZ],
    [maxX, floor.y, minZ], [maxX, floor.y, maxZ]]
  for (const { footprint, box } of local) {
    const corners = cornerCandidates(footprint, floor.y, padding)
    const yaw = box.yaw
    candidates.push(...(yaw ? corners.map((corner) => rotateAboutBox(corner, box, yaw)) : corners))
  }
  for (const point of candidates) {
    const key = point.join(',')
    if (!seen.has(key) && inside(point) && visible(point, point)) {
      seen.add(key)
      points.push(point)
    }
  }

  const open = new Set([0])
  const closed = new Set<number>()
  const best = points.map(() => Infinity)
  const parent = points.map(() => -1)
  const remaining = points.map((point) => horizontalDistance(point, goal))
  best[0] = 0
  let edgeChecks = 0
  while (open.size) {
    let index = -1
    for (const candidate of open) {
      if (index < 0 || best[candidate] + remaining[candidate] < best[index] + remaining[index]) index = candidate
    }
    if (index === 1) {
      const path: Point[] = []
      for (let cursor = index; cursor !== 0; cursor = parent[cursor]) path.push(points[cursor])
      return path.reverse()
    }
    open.delete(index)
    closed.add(index)
    for (const [next, point] of points.entries()) {
      if (closed.has(next)) continue
      const cost = best[index] + horizontalDistance(points[index], point)
      if (cost >= best[next]) continue
      if (++edgeChecks > maxEdgeChecks) return
      if (!visible(points[index], point)) continue
      best[next] = cost
      parent[next] = index
      open.add(next)
    }
  }
}
