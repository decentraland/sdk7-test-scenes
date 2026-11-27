import { exportNavMesh, type BoxObstacle } from 'recast-navigation'
import { generateTileCache } from 'recast-navigation/generators'
import type { NavMesh } from 'navcat'
import { createDetourNavigatorFromMesh } from '../navmesh/detour-query'
import { initializeDetour } from '../navmesh/detour-runtime'
import { NAVIGATION_BAKE, toRecastGeometry } from '../navmesh/geometry'
import type { Navigator, Point } from '../navmesh/types'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh } from '../navigation'
import { bakeDetourMesh } from '../../tools/navmesh/bake-detour'
import { createDirectRoom } from './direct-room'
import { AGENT_RADII, type Anchor, type Profile, type Round, roundSurfaces, toRoom, toWorld } from './layout'
import { openRetainedTiles, ROUND_TILE_VOXELS, type PassageEdit } from './retained-tiles'
import { createRoomGrid, routeRound, type Leg } from './routes'

export const ROUND_MODES = [
  { id: 'modules', label: 'Prepared rooms · navcat' },
  { id: 'polygons', label: 'Direct polygons · navcat' },
  { id: 'navcat', label: 'Full bake · navcat' },
  { id: 'detour', label: 'Full bake · Detour' },
  { id: 'tilecache', label: 'Local edits · Detour TileCache' },
  { id: 'grid', label: 'Cell graph · ngraph.path' },
  { id: 'retained', label: 'Cached tiles · navcat' }
] as const
export type Mode = typeof ROUND_MODES[number]['id']
export type PreparedRooms = Record<Profile, NavMesh>

type RoundMap = {
  route(from: Anchor, to: Anchor): ReturnType<Navigator['route']>
  physicalGate?(): boolean
  request(closed: boolean, edit: PassageEdit): void
  update(): boolean
  dispose(): void
  counts?: Record<string, number>
}

function moduleMap(round: Round, nav: Navigator, measure?: () => Record<string, number>): RoundMap {
  return {
    route(from, to) {
      const room = round.rooms[from.deck]
      const result = nav.route(toRoom(room, from.point), toRoom(room, to.point))
      return { ...result, points: result.points.map((p) => toWorld(room, p)) }
    },
    request() {},
    update: () => true,
    dispose() {},
    get counts() { return measure?.() }
  }
}

function gateCrossing(round: Round, nav: Navigator) {
  const { x0, x1, z0, z1, y0, y1 } = round.gate
  const x = (x0 + x1) / 2
  const z = (z0 + z1) / 2
  const y = (y0 + y1) / 2
  const slope = (y1 - y0) / (z1 - z0)
  const query = (offset: number): Point => [x, y + offset * slope, z + offset]
  const route = nav.route(query(-1.3), query(1.3))
  return route.status === 'complete' && route.points.slice(1).some((to, index) => {
    const from = route.points[index]
    if (from[2] > z || to[2] < z || to[2] === from[2]) return false
    const t = (z - from[2]) / (to[2] - from[2])
    const crossingX = from[0] + (to[0] - from[0]) * t
    const crossingY = from[1] + (to[1] - from[1]) * t
    return crossingX >= x0 && crossingX <= x1 && Math.abs(crossingY - y) < .4
  })
}

function bakedMap(round: Round, mode: 'navcat' | 'detour', profile: Profile): RoundMap {
  const settings = { ...NAVIGATION_BAKE, radius: AGENT_RADII[profile] }
  let release: (() => void) | undefined
  let navigator: Navigator
  let size: () => number
  function bake(closed: boolean) {
    const surfaces = roundSurfaces(round, closed)
    if (mode === 'navcat') {
      const mesh = bakeNavcatMesh(surfaces, settings)
      if (!mesh.nodes.length) throw new Error('Round bake produced no walkable regions.')
      navigator = createNavcatNavigatorFromMesh(mesh)
      size = () => JSON.stringify(mesh).length
      return
    }
    const mesh = bakeDetourMesh(surfaces, settings)
    const previous = release
    let next: ReturnType<typeof createDetourNavigatorFromMesh>
    try {
      next = createDetourNavigatorFromMesh(mesh)
    } catch (error) {
      mesh.destroy()
      throw error
    }
    navigator = next
    release = () => next.dispose()
    size = () => exportNavMesh(mesh).byteLength
    previous?.()
  }
  bake(false)
  let next: boolean | undefined
  return {
    route: (from, to) => navigator.route(from.point, to.point),
    physicalGate: () => gateCrossing(round, navigator),
    request(value) { next = value },
    update() {
      if (next !== undefined) {
        bake(next)
        next = undefined
      }
      return true
    },
    dispose: () => release?.(),
    get counts() { return { navDataBytes: size() } }
  }
}

function tileCacheMap(round: Round, profile: Profile): RoundMap {
  const geometry = toRecastGeometry(roundSurfaces(round))
  const radius = AGENT_RADII[profile]
  const { cellSize: cs, cellHeight: ch, height, climb, slope } = NAVIGATION_BAKE
  const made = generateTileCache(geometry.positions, geometry.indices, {
    // Put a tile seam through the gate for both possible Z bounds of the round.
    cs, ch, tileSize: ROUND_TILE_VOXELS,
    walkableHeight: Math.ceil(height / ch), walkableRadius: Math.ceil(radius / cs),
    walkableClimb: Math.round(climb / ch), walkableSlopeAngle: slope,
    expectedLayersPerTile: 4, maxObstacles: 8
  })
  if (!made.success) throw new Error(made.error)
  const { navMesh, tileCache } = made
  let navigator: ReturnType<typeof createDetourNavigatorFromMesh>
  try {
    navigator = createDetourNavigatorFromMesh(navMesh)
  } catch (error) {
    tileCache.destroy()
    navMesh.destroy()
    throw error
  }
  const { x0, x1, y0, y1, z0, z1 } = round.gate
  const center = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + .35, z: -(z0 + z1) / 2 }
  const half = { x: (x1 - x0) / 2, y: 1, z: (z1 - z0) / 2 }
  let obstacle: BoxObstacle | undefined
  return {
    route: (from, to) => navigator.route(from.point, to.point),
    physicalGate: () => gateCrossing(round, navigator),
    request(closed) {
      if (closed && !obstacle) {
        const added = tileCache.addBoxObstacle(center, half, 0)
        if (!added.success) throw new Error('TileCache did not queue closure.')
        obstacle = added.obstacle
      } else if (!closed && obstacle) {
        if (!tileCache.removeObstacle(obstacle).success) throw new Error('TileCache did not queue reopening.')
        obstacle = undefined
      }
    },
    update() {
      const result = tileCache.update(navMesh)
      if (!result.success) throw new Error('TileCache update failed.')
      return result.upToDate
    },
    dispose() {
      tileCache.destroy()
      navigator.dispose()
    },
    get counts() { return { navDataBytes: exportNavMesh(navMesh).byteLength } }
  }
}

export async function openRound(round: Round, profile: Profile, mode: Mode, prepared: PreparedRooms) {
  if (mode === 'detour' || mode === 'tilecache') await initializeDetour()
  let map: RoundMap
  if (mode === 'modules' || mode === 'polygons') {
    const mesh = mode === 'modules' ? prepared[profile] : createDirectRoom(profile)
    map = moduleMap(round, createNavcatNavigatorFromMesh(mesh), () => ({ navDataBytes: JSON.stringify(mesh).length }))
  } else if (mode === 'grid') {
    const grid = createRoomGrid(profile)
    map = moduleMap(round, grid, () => ({ gridNodes: grid.nodes, gridEdges: grid.edges }))
  } else if (mode === 'retained') {
    const retained = openRetainedTiles(round, profile)
    map = {
      route: (from, to) => retained.navigator.route(from.point, to.point),
      physicalGate: () => gateCrossing(round, retained.navigator),
      request: retained.request,
      update: retained.update,
      dispose() {},
      get counts() { return retained.counts }
    }
  } else {
    map = mode === 'tilecache' ? tileCacheMap(round, profile) : bakedMap(round, mode, profile)
  }
  let revision = 0
  let closed = false
  let activeEdit: PassageEdit | undefined
  let ready = true
  const paths = new Map<string, Leg | undefined>()
  return {
    get revision() { return revision },
    get counts(): Record<string, number> { return { ...map.counts, cachedLocalRoutes: paths.size } },
    physicalGate: map.physicalGate,
    setGate(value: boolean, edit: PassageEdit = 'obstacle') {
      if (closed === value && (!value || activeEdit === edit)) return
      if (edit === 'gap' && mode === 'tilecache') throw new Error('Detour TileCache requires a temporary obstacle.')
      map.request(value, edit)
      if (map.physicalGate) paths.clear()
      closed = value
      activeEdit = edit
      revision++
      ready = false
    },
    update() {
      ready = ready || map.update()
      return ready
    },
    plan(from?: Anchor, to?: Anchor) {
      if (!ready) return
      const route = routeRound(round, profile, closed, map.route, from, to, paths)
      return route && { ...route, revision }
    },
    dispose: map.dispose
  }
}
