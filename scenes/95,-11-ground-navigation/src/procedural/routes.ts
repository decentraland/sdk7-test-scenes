import createGraph from 'ngraph.graph'
import { aStar } from 'ngraph.path'
import type { Point, Route } from '../navmesh/types'
import { AGENT_RADII, ROOM_SLABS, type Anchor, type Portal, type Profile, type Round } from './layout'

export type Leg = { points: Point[]; distance: number; portal?: Portal['kind']; portalId?: string; wait?: number }
export type ProceduralRoute = { legs: Leg[]; distance: number; portals: string[] }

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const length = (points: Point[]) => points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0)
type FindLocal = (from: Anchor, to: Anchor) => Route

export function routeRound(
  round: Round, profile: Profile, gateClosed: boolean, local: FindLocal,
  from: Anchor = round.start, to: Anchor = round.goal, cached?: Map<string, Leg | undefined>
): ProceduralRoute | undefined {
  const graph = createGraph<Anchor, Leg>()
  const anchors: [string, Anchor][] = [['start', from], ['goal', to]]
  // Retain endpoints of disabled portals as regular floor locations; only
  // their crossing edges are governed by permissions and the round event.
  for (const portal of round.portals) {
    anchors.push([portal.id + '/from', portal.from], [portal.id + '/to', portal.to])
  }
  for (const [id, anchor] of anchors) graph.addNode(id, anchor)
  for (const [id, origin] of anchors) {
    for (const [target, destination] of anchors) {
      if (id === target || target === 'start' || id === 'goal' || origin.deck !== destination.deck) continue
      const cache = id !== 'start' && target !== 'goal' ? cached : undefined
      const key = id + '→' + target
      let leg = cache?.get(key)
      if (!cache?.has(key)) {
        const route = local(origin, destination)
        if (route.status === 'complete' && route.points.length &&
            route.points.every((point) => Math.abs(point[1] - origin.point[1]) <= .35)) {
          leg = { points: route.points, distance: length(route.points) }
        }
        cache?.set(key, leg)
      }
      if (leg) graph.addLink(id, target, leg)
    }
  }
  for (const portal of round.portals) {
    if ((gateClosed && portal.id === round.gatePortal) || (portal.onlyScout && profile !== 'scout')) continue
    const fromId = portal.id + '/from'
    const toId = portal.id + '/to'
    const forward = { points: portal.waypoints, distance: length(portal.waypoints),
      portal: portal.kind, portalId: portal.id, wait: portal.kind === 'lift' ? 1.3 : undefined }
    graph.addLink(fromId, toId, forward)
    if (portal.twoWay) graph.addLink(toId, fromId, { ...forward, points: forward.points.slice().reverse() })
  }
  // Use a zero heuristic because a lift's action cost doesn't follow a spatial lower bound.
  const path = aStar(graph, { oriented: true, distance: (_, __, link) => link.data.distance / 3.5 + (link.data.wait ?? 0) })
    .find('start', 'goal').slice().reverse()
  if (path.length < 2) return
  const legs = path.slice(1).map((node, index) => graph.getLink(path[index].id, node.id)!.data)
  return { legs, distance: legs.reduce((sum, leg) => sum + leg.distance, 0),
    portals: legs.flatMap((leg) => leg.portalId ? [leg.portalId] : []) }
}

const GRID_STEP = .25
const gridId = (ix: number, iz: number) => ix + ',' + iz
const empty: Route = { status: 'unreachable', points: [] }

export function createRoomGrid(profile: Profile) {
  const radius = AGENT_RADII[profile]
  const graph = createGraph<Point, undefined>()

  function clear([x, , z]: Point) {
    // Square footprint is a conservative clearance requirement. Cardinal
    // edges plus a swept midpoint test prohibit diagonal corner cuts.
    return [-radius, 0, radius].every((dx) => [-radius, 0, radius].every((dz) =>
      ROOM_SLABS.some((slab) => x + dx >= slab.x0 && x + dx <= slab.x1 && z + dz >= slab.z0 && z + dz <= slab.z1)))
  }

  function segmentClear(start: Point, end: Point) {
    const samples = Math.max(1, Math.ceil(distance(start, end) / (GRID_STEP / 4)))
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      if (!clear([start[0] + (end[0] - start[0]) * t, 0, start[2] + (end[2] - start[2]) * t])) return false
    }
    return true
  }

  for (let ix = -16; ix <= 16; ix++) {
    for (let iz = -20; iz <= 20; iz++) {
      const point: Point = [ix * GRID_STEP, 0, iz * GRID_STEP]
      if (!clear(point)) continue
      const id = gridId(ix, iz)
      graph.addNode(id, point)
      for (const neighbor of [gridId(ix - 1, iz), gridId(ix, iz - 1)]) {
        const target = graph.getNode(neighbor)
        if (target && segmentClear(point, target.data)) graph.addLink(id, neighbor)
      }
    }
  }
  function endpoint(point: Point) {
    if (Math.abs(point[1]) > .35 || !clear(point)) return
    const ix = Math.round(point[0] / GRID_STEP)
    const iz = Math.round(point[2] / GRID_STEP)
    let best: { id: string; separation: number } | undefined
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const id = gridId(ix + dx, iz + dz)
        const node = graph.getNode(id)
        if (!node || !segmentClear(point, node.data)) continue
        const separation = distance(point, node.data)
        if (!best || separation < best.separation) best = { id, separation }
      }
    }
    return best?.id
  }

  const search = aStar(graph, { heuristic: (from, to) => distance(from.data, to.data), distance: () => GRID_STEP })
  return {
    nodes: graph.getNodeCount(),
    edges: graph.getLinkCount(),
    route(start: Point, goal: Point): Route {
      const from = endpoint(start)
      const to = endpoint(goal)
      if (!from || !to) return empty
      if (from === to && segmentClear(start, goal)) return { status: 'complete', points: [start, goal] }
      const path = search.find(from, to)
      return path.length ? { status: 'complete', points: [start, ...path.slice().reverse().map((node) => node.data), goal] } : empty
    }
  }
}

export type RouteGuard = (from: Point, to: Point, portal: Leg['portal']) => boolean

export function createRouteFollower(start: Point, route: ProceduralRoute, allowed?: RouteGuard) {
  let position = start
  let leg = 0
  let index = 0
  let moved = 0
  let wait = 0
  return {
    get position() { return position },
    get moved() { return moved },
    get complete() { return leg === route.legs.length },
    get action() { return route.legs[leg]?.portal },
    step(seconds: number) {
      let remaining = seconds
      while (remaining > 0 && leg < route.legs.length) {
        const current = route.legs[leg]
        if (!index && current.wait && wait < current.wait) {
          const used = Math.min(remaining, current.wait - wait)
          wait += used
          remaining -= used
          if (remaining <= 0) break
        }
        const target = current.points[index]
        const length = distance(position, target)
        const traveled = Math.min(length, remaining * 3.5)
        const alpha = length > 0 ? traveled / length : 1
        const next: Point = alpha === 1 ? target : [
          position[0] + (target[0] - position[0]) * alpha,
          position[1] + (target[1] - position[1]) * alpha,
          position[2] + (target[2] - position[2]) * alpha
        ]
        if (allowed && !allowed(position, next, current.portal)) {
          throw new Error('Box3D blocked ' + (current.portal ?? 'walking') + ' at ' + next.map(value => value.toFixed(3)).join(', '))
        }
        moved += traveled
        remaining -= traveled / 3.5
        position = next
        if (alpha < 1) break
        index++
        if (index === current.points.length) {
          index = wait = 0
          leg++
        }
      }
    }
  }
}
