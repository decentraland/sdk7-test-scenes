import type { Backend, Point, Route } from '../navmesh/types'
import { distance } from './routes'
import { openDestructibleGraph } from './destructible-graph'
import { openDestructibleRaster } from './destructible-tiles'
import { openDestructibleVector } from './destructible-vector'
import {
  BRIDGE_BOUNDS, BRIDGE_FOLLOWER, BRIDGE_GOAL, BRIDGE_PROFILES, BRIDGE_RADIUS, BRIDGE_STANDING,
  bridgeCellMask, bridgeClearance, bridgeSurfaces, dirtyBridgeRects, supportedBridgeStep,
  type BridgeGeometry, type BridgePhase, type BridgeProfile, type Hole
} from './destructible-layout'

export const BRIDGE_METHODS = [
  { id: 'graph', label: 'Authored cell graph', geometry: 'cells' },
  { id: 'vector', label: 'Vector visibility', geometry: 'exact' },
  { id: 'navcat-dirty', label: 'navcat · dirty tiles', geometry: 'exact', backend: 'navcat', strategy: 'dirty' },
  { id: 'detour-dirty', label: 'Detour · dirty tiles', geometry: 'exact', backend: 'detour', strategy: 'dirty' },
  { id: 'navcat-full', label: 'navcat · full tiled bake', geometry: 'exact', backend: 'navcat', strategy: 'full' },
  { id: 'detour-full', label: 'Detour · full tiled bake', geometry: 'exact', backend: 'detour', strategy: 'full' }
] as const satisfies readonly (
  { id: string; label: string; geometry: BridgeGeometry; backend?: Backend; strategy?: 'dirty' | 'full' }
)[]
export type BridgeMethod = typeof BRIDGE_METHODS[number]
type BridgeSurfaceState = Pick<BridgePhase, 'holes'>
type UpdateStats = { rebuiltTiles?: number; totalTiles?: number; changedCells?: number; changedHoles?: number }
type BridgeDriver = {
  update(next: BridgeSurfaceState): UpdateStats
  route(profile: BridgeProfile, from: Point, to: Point): Route
  dispose(): void
}

export function geometryHoles(phase: BridgeSurfaceState, kind: BridgeGeometry) {
  return kind === 'cells' ? bridgeCellMask(phase.holes).cells : phase.holes
}

export async function openBridge(method: BridgeMethod, phase: BridgeSurfaceState): Promise<BridgeDriver> {
  if (method.id === 'graph') {
    const graph = openDestructibleGraph(BRIDGE_BOUNDS)
    graph.update(bridgeCellMask(phase.holes).ids)
    return {
      update: (next) => graph.update(bridgeCellMask(next.holes).ids),
      route: (profile, from, to) => graph.route(from, to, BRIDGE_RADIUS[profile]),
      dispose() {}
    }
  }
  if (method.id === 'vector') {
    const vector = await openDestructibleVector(BRIDGE_BOUNDS)
    vector.update(phase.holes)
    return {
      update: (next) => vector.update(next.holes),
      route: (profile, from, to) => vector.route(from, to, BRIDGE_RADIUS[profile]),
      dispose: () => { vector.dispose?.() }
    }
  }
  let previousHoles = phase.holes
  const surfaces = bridgeSurfaces(previousHoles)
  const maps = new Map<BridgeProfile, Awaited<ReturnType<typeof openDestructibleRaster>>>()
  function dispose() {
    for (const nav of maps.values()) nav.dispose()
    maps.clear()
  }
  try {
    for (const profile of BRIDGE_PROFILES) {
      maps.set(profile, await openDestructibleRaster(method.backend, method.strategy, BRIDGE_BOUNDS, surfaces, BRIDGE_RADIUS[profile]))
    }
  } catch (error) {
    dispose()
    throw error
  }
  return {
    update(next) {
      const holes = next.holes
      const surfaces = bridgeSurfaces(holes)
      const dirty = dirtyBridgeRects(previousHoles, holes)
      let rebuiltTiles = 0, totalTiles = 0
      // A failed profile must never leave mixed revisions available to queries.
      try {
        for (const nav of maps.values()) {
          const { rebuilt, total } = nav.update(surfaces, dirty)
          rebuiltTiles += rebuilt
          totalTiles += total
        }
      } catch (error) {
        dispose()
        throw error
      }
      previousHoles = holes
      return { rebuiltTiles, totalTiles }
    },
    route(profile, from, to) {
      const nav = maps.get(profile)
      if (!nav) throw new Error('Bridge navigation is disposed.')
      return nav.route(from, to)
    },
    dispose
  }
}

export function inspectBridgeRoute(route: Route, from: Point, to: Point, radius: number, holes: readonly Hole[]) {
  if (route.status === 'unreachable') return { outcome: 'unreachable' as const, points: [], metres: 0, clearance: null }
  if (route.points.length < 2 || distance(route.points[0], from) > .3 || distance(route.points[route.points.length - 1], to) > .3) {
    return { outcome: 'unsafe' as const, points: route.points, metres: 0, clearance: null }
  }
  const points: Point[] = [from, ...route.points, to]
  const mover = createCharacterMover({ radius, height: 1.6 }, meshSurfaces(bridgeSurfaces(holes)))
  let clearance = Infinity, metres = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    clearance = Math.min(clearance, bridgeClearance(a, b, holes))
    if (!supportedBridgeStep(a, b, radius, holes) || !hasSurfaceSupport(mover, b, .26)) {
      return { outcome: 'unsafe' as const, points, metres: 0, clearance }
    }
    metres += distance(a, b)
  }
  return { outcome: 'complete' as const, points, metres, clearance }
}

export function observeBridgeBreak(stale: Route, holes: readonly Hole[]) {
  const radius = BRIDGE_RADIUS.scout
  const path = inspectBridgeRoute(stale, BRIDGE_FOLLOWER, BRIDGE_GOAL, radius, [])
  if (path.outcome !== 'complete') throw new Error('The stale-route actor needs a valid approach before the break.')
  const waypoint = path.points.find((point) => Math.hypot(point[0] - BRIDGE_FOLLOWER[0], point[2] - BRIDGE_FOLLOWER[2]) > .21)
  if (!waypoint) throw new Error('The stale route has no next movement step.')
  const [x, y, z] = BRIDGE_FOLLOWER
  const dx = waypoint[0] - x, dz = waypoint[2] - z
  const scale = .21 / Math.hypot(dx, dz)
  const step: Point = [x + dx * scale, y, z + dz * scale]
  const mover = createCharacterMover({ radius, height: 1.6 }, meshSurfaces(bridgeSurfaces(holes)))
  const fell = !hasSurfaceSupport(mover, BRIDGE_STANDING, .2)
  const stopped = hasSurfaceSupport(mover, BRIDGE_FOLLOWER, .2) &&
    !supportedBridgeStep(BRIDGE_FOLLOWER, step, radius, holes)
  if (!fell || !stopped) throw new Error('The collapse must drop the standing actor and block the stale step.')
  return { fell, stopped, follower: BRIDGE_FOLLOWER, falling: BRIDGE_STANDING }
}
import { createCharacterMover } from '../character-mover/index'
import { hasSurfaceSupport, meshSurfaces } from '../character-mover/surface-support'
