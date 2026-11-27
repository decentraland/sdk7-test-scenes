import { createDetourNavigatorFromMesh } from '../navmesh/detour-query'
import { initializeDetour } from '../navmesh/detour-runtime'
import { NAVIGATION_BAKE } from '../navmesh/geometry'
import type { Navigation, Point, Route, Surface } from '../navmesh/types'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh } from '../navigation'
import { bakeDetourMesh } from '../../tools/navmesh/bake-detour'
import { rectDistance, type Rect } from './clearance'
import { slabSurface } from './layout'
import { COUPLED_FLOORS, createCoupledPublication, type Connector, type CoupledFloor, type FloorJob, type Topology } from './coupled-publication'

export { COUPLED_FLOORS } from './coupled-publication'
export const COUPLED_STATES: readonly [Topology, Topology, Topology] = [
  ['near', 'closed'], ['closed', 'near'], ['closed', 'shifted']
]
export const COUPLED_BACKENDS = ['navcat', 'detour'] as const
export type CoupledBackend = typeof COUPLED_BACKENDS[number]
const radius = .3
// Keep one voxel of margin at the bridge entrances after contour simplification.
export const COUPLED_BAKE_RADIUS = .4
const bake = { ...NAVIGATION_BAKE, radius: COUPLED_BAKE_RADIUS, cellSize: .1, maxSimplificationError: .1 }
const bounds: Rect = [1, 2, 15, 13]
const bypass = [9.5, 12] as const
const bridges = { near: [3, 5.3], shifted: [5.6, 8.1] } as const
const heights = [0, 3] as const

export function coupledFloor(floor: CoupledFloor, connector: Connector) {
  const y = heights[floor]
  const spans = connector === 'closed' ? [bypass] : [bridges[connector], bypass]
  const fixed: Rect[] = [[1, 2, 5, 13], [11, 2, 15, 13], [5, bypass[0], 11, bypass[1]]]
  const bridge: Rect | undefined = connector === 'closed' ? undefined : [5, bridges[connector][0], 11, bridges[connector][1]]
  const gaps: Rect[] = spans.map(([lo], i) => [5, i ? spans[i - 1][1] : bounds[1], 11, lo])
  gaps.push([5, bypass[1], 11, bounds[3]])
  return { y, fixed, bridge, gaps }
}

export function coupledSurfaces(floor: CoupledFloor, connector: Connector): Surface[] {
  const { y, fixed, bridge } = coupledFloor(floor, connector)
  const rects = bridge ? [...fixed, bridge] : fixed
  return rects.map(([x0, z0, x1, z1]) => slabSurface({ x0, z0, x1, z1, y0: y, y1: y }))
}

export const COUPLED_ACTORS: readonly { floor: CoupledFloor; from: Point; goal: Point }[] = [
  { floor: 0, from: [3, 0, 4.2], goal: [13, 0, 4.2] },
  { floor: 1, from: [3, 3, 4.2], goal: [13, 3, 4.2] },
  { floor: 1, from: [3, 3, 10.75], goal: [13, 3, 10.75] }
]

export function isCoupledStepSafe(topology: Topology, floor: CoupledFloor, from: Point, to: Point) {
  const { y, gaps } = coupledFloor(floor, topology[floor])
  const [x0, z0, x1, z1] = bounds
  return [from, to].every(([x, pointY, z]) =>
    Math.abs(y - pointY) <= .25 && Math.min(x - x0, x1 - x, z - z0, z1 - z) >= radius
  ) && gaps.every((gap) => rectDistance(from, to, gap) + 1e-5 >= radius)
}

export function judgeCoupledRoute(route: Route, topology: Topology, floor: CoupledFloor, from: Point, goal: Point) {
  let crossing: 'near' | 'shifted' | 'bypass' | undefined
  let safe = route.status === 'complete' && route.points.length >= 2
  const near = (p: Point, end: Point) => Math.hypot(p[0] - end[0], p[1] - end[1], p[2] - end[2]) <= .25
  if (safe) safe = near(route.points[0], from) && near(route.points[route.points.length - 1], goal)
  for (let i = 1; i < route.points.length; i++) {
    const a = route.points[i - 1], b = route.points[i]
    safe = isCoupledStepSafe(topology, floor, a, b) && safe
    if (a[0] < 8 && b[0] >= 8) {
      const z = a[2] + (b[2] - a[2]) * (8 - a[0]) / (b[0] - a[0])
      crossing = z < bridges.shifted[0] ? 'near' : z < bypass[0] ? 'shifted' : 'bypass'
    }
  }
  return { safe, crossing }
}

function bakeNavigation(input: Surface[], backend: CoupledBackend): Navigation {
  if (backend === 'navcat') {
    const mesh = bakeNavcatMesh(input, bake)
    if (!mesh.nodes.length) throw new Error('No walkable polygons for coupled floors.')
    return { ...createNavcatNavigatorFromMesh(mesh), dispose() {} }
  }
  const mesh = bakeDetourMesh(input, bake)
  try {
    return createDetourNavigatorFromMesh(mesh)
  } catch (error) {
    mesh.destroy()
    throw error
  }
}

export function fullCoupledBake(target: Topology, backend: CoupledBackend) {
  return bakeNavigation(COUPLED_FLOORS.flatMap((floor) => coupledSurfaces(floor, target[floor])), backend)
}

export async function openCoupledTopology(backend: CoupledBackend) {
  if (backend === 'detour') await initializeDetour()
  const bakeFloor = (floor: CoupledFloor, connector: Connector) => bakeNavigation(coupledSurfaces(floor, connector), backend)
  const initial = COUPLED_STATES[0]
  const lower = bakeFloor(0, initial[0])
  let snapshot: [Navigation, Navigation]
  try {
    snapshot = [lower, bakeFloor(1, initial[1])]
  } catch (error) {
    lower.dispose()
    throw error
  }
  const state = createCoupledPublication(initial, snapshot)
  return {
    get published() { return state.published },
    request: state.request,
    finish(job: FloorJob) {
      // The fixture supplies results in a chosen order. Building them here
      // models the completed payload and keeps the SDK example worker-free.
      const nav = bakeFloor(job.floor, job.connector)
      let handedOff = false
      try {
        return state.finish(job, () => { handedOff = true; return nav })
      } finally {
        if (!handedOff) nav.dispose()
      }
    },
    route(floor: CoupledFloor, from: Point, goal: Point) {
      return { revision: state.published, ...state.floor(floor).route(from, goal) }
    },
    fullBake(target: Topology) {
      state.floor(0)
      return fullCoupledBake(target, backend)
    },
    dispose: state.dispose
  }
}
