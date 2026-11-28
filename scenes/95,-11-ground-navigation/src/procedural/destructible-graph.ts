import createGraph from 'ngraph.graph'
import { nba } from 'ngraph.path'
import type { Point, Route } from '../navmesh/types'
import { rectDistance, type Rect } from './clearance'

const EPSILON = 1e-6
const unreachable: Route = { status: 'unreachable', points: [] }
const separation = (from: Point, to: Point) => Math.hypot(from[0] - to[0], from[2] - to[2])

export function openDestructibleGraph([minX, minZ, maxX, maxZ]: Rect, cellSize = 1) {
  const columns = Math.round((maxX - minX) / cellSize)
  const rows = Math.round((maxZ - minZ) / cellSize)
  if (!Number.isFinite(cellSize) || cellSize <= 0 || !Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) ||
      columns < 1 || rows < 1 || Math.abs(maxX - minX - columns * cellSize) > EPSILON ||
      Math.abs(maxZ - minZ - rows * cellSize) > EPSILON) {
    throw new RangeError('Destructible floor bounds must contain whole cells.')
  }

  let blocked = new Set<number>()
  // Seam samples allow a larger NPC to use a lane centred between two intact pieces.
  const step = cellSize / 2
  const sampleColumns = columns * 2 + 1
  const sampleRows = rows * 2 + 1
  const sampleId = (x: number, z: number) => z * sampleColumns + x
  const graph = createGraph<Point, undefined>()
  for (let z = 0; z < sampleRows; z++) {
    for (let x = 0; x < sampleColumns; x++) {
      const id = sampleId(x, z)
      graph.addNode(id, [minX + x * step, 0, minZ + z * step])
      if (x) graph.addLink(sampleId(x - 1, z), id)
      if (z) graph.addLink(sampleId(x, z - 1), id)
    }
  }

  function inFloor([x, y, z]: Point, radius: number) {
    return Math.abs(y) <= .35 && Math.min(x - minX, maxX - x, z - minZ, maxZ - z) >= radius
  }

  function segmentClear(from: Point, to: Point, radius: number) {
    if (!inFloor(from, radius) || !inFloor(to, radius)) return false
    if (!blocked.size) return true
    const padding = radius + EPSILON
    const firstX = Math.max(0, Math.floor((Math.min(from[0], to[0]) - padding - minX) / cellSize))
    const lastX = Math.min(columns - 1, Math.floor((Math.max(from[0], to[0]) + padding - minX) / cellSize))
    const firstZ = Math.max(0, Math.floor((Math.min(from[2], to[2]) - padding - minZ) / cellSize))
    const lastZ = Math.min(rows - 1, Math.floor((Math.max(from[2], to[2]) + padding - minZ) / cellSize))
    for (let z = firstZ; z <= lastZ; z++) {
      for (let x = firstX; x <= lastX; x++) {
        if (!blocked.has(z * columns + x)) continue
        const loX = minX + x * cellSize, loZ = minZ + z * cellSize
        if (rectDistance(from, to, [loX, loZ, loX + cellSize, loZ + cellSize]) <= padding) return false
      }
    }
    return true
  }

  function attach(id: 'start' | 'goal', point: Point, radius: number) {
    graph.addNode(id, point)
    const ix = Math.floor((point[0] - minX) / step)
    const iz = Math.floor((point[2] - minZ) / step)
    for (let z = Math.max(0, iz - 1); z <= Math.min(sampleRows - 1, iz + 2); z++) {
      for (let x = Math.max(0, ix - 1); x <= Math.min(sampleColumns - 1, ix + 2); x++) {
        const sample = graph.getNode(sampleId(x, z))!
        if (segmentClear(point, sample.data, radius)) graph.addLink(id, sample.id)
      }
    }
  }

  return {
    update(blockedCells: readonly number[]) {
      const next = new Set(blockedCells)
      let changedCells = 0
      for (const id of next) {
        if (!Number.isSafeInteger(id) || id < 0 || id >= columns * rows) throw new RangeError('Invalid destructible cell ' + id)
        if (!blocked.has(id)) changedCells++
      }
      for (const id of blocked) if (!next.has(id)) changedCells++
      // The graph stays connected on paper. Queries filter edges against the live support mask.
      blocked = next
      return { changedCells }
    },
    route(from: Point, to: Point, radius: number): Route {
      if (!Number.isFinite(radius) || radius < 0 ||
          !segmentClear(from, from, radius) || !segmentClear(to, to, radius)) return unreachable
      if (segmentClear(from, to, radius)) return { status: 'complete', points: [from, to] }

      try {
        attach('start', from, radius)
        attach('goal', to, radius)
        const search = nba(graph, {
          heuristic: (a, b) => separation(a.data, b.data),
          distance: (a, b) => separation(a.data, b.data),
          blocked: (a, b) => !segmentClear(a.data, b.data, radius)
        })
        const path = search.find('start', 'goal').slice().reverse().map(({ data }) => data)
        if (path[0] !== from || path[path.length - 1] !== to) return unreachable
        const points: Point[] = [from]
        let anchor = 0
        while (anchor < path.length - 1) {
          let next = path.length - 1
          while (next > anchor && !segmentClear(path[anchor], path[next], radius)) next--
          if (next === anchor) return unreachable
          points.push(path[next])
          anchor = next
        }
        return { status: 'complete', points }
      } finally {
        graph.removeNode('start')
        graph.removeNode('goal')
      }
    }
  }
}
