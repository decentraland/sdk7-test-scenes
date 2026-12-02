import type { Point, Route } from '../navmesh/types'
import {
  inflate, overlaps, prepareVectorHole, vectorBounds, vectorMovementCheck, vectorWaypoints,
  type PreparedHole, type VectorBounds, type VectorHole, type VectorPoint
} from './destructible-vector-geometry'

type Edge = { endpoints: readonly [string, string]; bounds: VectorBounds; clear: boolean }
type RadiusCache = { edges: Map<string, Edge>; waypoints?: Map<string, VectorPoint> }

const unreachable = (): Route => ({ status: 'unreachable', points: [] })
const xz = ([x, , z]: Point): VectorPoint => [x, z]
const distance = ([x, z]: VectorPoint, [ax, az]: VectorPoint) => Math.hypot(x - ax, z - az)
const holeKey = (ring: VectorHole) => JSON.stringify(ring)

export function openDestructibleVector(bounds: VectorBounds) {
  let holes = new Map<string, PreparedHole>()
  const caches = new Map<number, RadiusCache>()

  function update(next: readonly VectorHole[]) {
    const updated = new Map<string, PreparedHole>()
    for (const ring of next) {
      const key = holeKey(ring)
      updated.set(key, holes.get(key) ?? prepareVectorHole(ring))
    }
    const changed = [
      ...[...holes].filter(([key]) => !updated.has(key)),
      ...[...updated].filter(([key]) => !holes.has(key))
    ].map(([, hole]) => hole.bounds)
    holes = updated
    let invalidatedEdges = 0, retainedEdges = 0
    for (const [radius, cache] of caches) {
      if (changed.length) cache.waypoints = undefined
      const affected = changed.map((hole) => inflate(hole, radius))
      for (const [key, edge] of cache.edges) {
        if (affected.some((hole) => overlaps(edge.bounds, hole))) {
          cache.edges.delete(key)
          invalidatedEdges++
        } else retainedEdges++
      }
    }
    return { changedHoles: changed.length, invalidatedEdges, retainedEdges }
  }

  function route(from: Point, to: Point, radius: number): Route {
    if (!Number.isFinite(radius) || radius < 0 || !from.every(Number.isFinite) || !to.every(Number.isFinite) ||
        Math.abs(from[1]) > 1e-7 || Math.abs(to[1]) > 1e-7) return unreachable()
    const obstacles = [...holes.values()]
    const clear = vectorMovementCheck(bounds, obstacles, radius)
    const start = xz(from), goal = xz(to)
    if (clear(start, goal)) return { status: 'complete', points: [from, to] }
    if (!clear(start, start) || !clear(goal, goal)) return unreachable()

    const cache: RadiusCache = caches.get(radius) ?? { edges: new Map() }
    caches.delete(radius)
    caches.set(radius, cache)
    // The scene typically queries two radii. Limit storage for arbitrary callers.
    if (caches.size > 4) {
      const oldest = caches.keys().next().value
      if (oldest !== undefined) caches.delete(oldest)
    }
    if (!cache.waypoints) {
      cache.waypoints = vectorWaypoints(bounds, obstacles, radius, clear)
      for (const [key, entry] of cache.edges) {
        if (!entry.endpoints.every((endpoint) => cache.waypoints!.has(endpoint))) cache.edges.delete(key)
      }
    }
    const waypoints = [...cache.waypoints.values(), start, goal]
    const keys = [...cache.waypoints.keys()]
    const startIndex = waypoints.length - 2, goalIndex = waypoints.length - 1
    function visible(i: number, j: number) {
      const a = waypoints[i], b = waypoints[j]
      if (i >= startIndex || j >= startIndex) return clear(a, b)
      if (keys[i] > keys[j]) [i, j] = [j, i]
      const key = keys[i] + '|' + keys[j]
      const saved = cache.edges.get(key)
      if (saved) return saved.clear
      const allowed = clear(a, b)
      cache.edges.set(key, { endpoints: [keys[i], keys[j]], bounds: vectorBounds([a, b]), clear: allowed })
      return allowed
    }
    const open = new Set([startIndex])
    const best = waypoints.map(() => Infinity), parent = waypoints.map(() => -1)
    const toGoal = waypoints.map((point) => distance(point, goal))
    best[startIndex] = 0
    while (open.size) {
      let index = -1
      for (const candidate of open) {
        if (index < 0 || best[candidate] + toGoal[candidate] < best[index] + toGoal[index]) index = candidate
      }
      if (index === goalIndex) {
        const points: Point[] = [to]
        for (let step = parent[index]; step !== startIndex; step = parent[step]) {
          const [x, z] = waypoints[step]
          points.push([x, 0, z])
        }
        points.push(from)
        return { status: 'complete', points: points.reverse() }
      }
      open.delete(index)
      for (const [next, point] of waypoints.entries()) {
        const cost = best[index] + distance(waypoints[index], point)
        if (cost + 1e-9 >= best[next] || !visible(index, next)) continue
        best[next] = cost
        parent[next] = index
        open.add(next)
      }
    }
    return unreachable()
  }

  return {
    update, route,
    dispose() {
      holes.clear()
      caches.clear()
    }
  }
}
