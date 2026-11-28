import { createDetourNavigatorFromMesh } from '../../navmesh/detour-query'
import { initializeDetour } from '../../navmesh/detour-runtime'
import { NAVIGATION_BAKE } from '../../navmesh/geometry'
import type { Backend, Navigation, Point, Route, Surface } from '../../navmesh/types'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh } from '../../navigation'
import { bakeDetourMesh } from '../../../tools/navmesh/bake-detour'
import { bridgeSurfaces, rectHole } from '../../procedural/destructible-layout'
import { slabSurface, type Slab } from '../../procedural/layout'
import { distance } from '../../procedural/routes'
import type { Rect } from '../../procedural/clearance'

export type Floor = 0 | 1
export type Place = { floor: Floor; point: Point }
export const START: Place = { floor: 0, point: [7.1, 0, 2.4] }
export const HELPER_START: Place = { floor: 0, point: [12, 0, 2.8] }
export const SWITCH: Place = { floor: 0, point: [10.55, 0, 5.75] }
export const UPPER_DROP: Place = { floor: 1, point: [12.4, 3, 12] }
export const LOWER_DROP: Place = { floor: 0, point: [12.4, 0, 12] }
export const BLOCKER: Rect = [7.65, 3.55, 9.0, 4.65]
const lowerBounds: Rect = [1.5, 1.5, 14.5, 6.5]
export const LOWER_SUPPORT: readonly Slab[] = [
  { x0: 1.5, x1: 14.5, z0: 1.5, z1: 6.5, y0: 0, y1: 0 },
  { x0: 11.2, x1: 14.5, z0: 6.5, z1: 13.8, y0: 0, y1: 0 }
]
export const UPPER_SUPPORT: Slab = { x0: 1.5, x1: 14.5, z0: 10.5, z1: 14.2, y0: 3, y1: 3 }

function crossing(x: number, lowZ: number, highZ: number, halfWidth: number, opening = halfWidth * 2) {
  const from: Place = { floor: 0, point: [x, 0, lowZ] }
  const to: Place = { floor: 1, point: [x, 3, highZ] }
  const support: Slab = { x0: x - halfWidth, x1: x + halfWidth, z0: 6.5, z1: 10.5, y0: 0, y1: 3 }
  const waypoints: Point[] = [from.point, [x, 0, 6.5], [x, 3, 10.5], to.point]
  return { from, to, support, waypoints, opening }
}
export const DOOR = crossing(9.5, 5.8, 11.2, .85, .60)
export const RAMP = crossing(3.25, 5.8, 11.2, 1.05)
export const DELIVERY_PROFILES = { compact: .24, bulky: .34 } as const
export type DeliveryProfile = keyof typeof DELIVERY_PROFILES
export const fitsCrossing = (profile: DeliveryProfile, pass: typeof DOOR) => DELIVERY_PROFILES[profile] * 2 <= pass.opening

// Both profiles share the deck bakes, eroded for the wider carrier.
const settings = { ...NAVIGATION_BAKE, radius: .36, cellSize: .1, cellHeight: .05,
  maxSimplificationError: .18, minRegionSize: 1, mergeRegionSize: 2 }

function bakeNavigation(backend: Backend, surfaces: readonly Surface[]): Navigation {
  if (backend === 'navcat') return { ...createNavcatNavigatorFromMesh(bakeNavcatMesh(surfaces, settings)), dispose() {} }
  const mesh = bakeDetourMesh(surfaces, settings)
  try {
    return createDetourNavigatorFromMesh(mesh)
  } catch (error) {
    mesh.destroy()
    throw error
  }
}

export type GroundRoute =
  | { status: 'unreachable'; reason: 'floor-mismatch' | 'no-complete-route' | 'endpoint-mismatch'; points: []; metres: null }
  | { status: 'partial'; reason: 'goal-not-reached'; points: Point[]; metres: number }
  | { status: 'complete'; points: Point[]; metres: number }

export function routeEndsAt(points: readonly Point[], place: Place) {
  const end = points[points.length - 1]
  return Boolean(end && Math.abs(end[1] - place.floor * 3) <= .2 && distance(end, place.point) <= .24)
}

export const pathLength = (points: readonly Point[]) =>
  points.slice(1).reduce((sum, next, i) => sum + distance(points[i], next), 0)

export async function openDeliveryMap(backend: Backend) {
  if (backend === 'detour') await initializeDetour()
  const created: Navigation[] = []
  function build(surfaces: readonly Surface[]) {
    const nav = bakeNavigation(backend, surfaces)
    created.push(nav)
    return nav
  }
  const dispose = () => { for (const nav of created.splice(0)) nav.dispose() }
  try {
    const lower = build(LOWER_SUPPORT.map(slabSurface))
    const obstructed = build([...bridgeSurfaces([rectHole(BLOCKER)], lowerBounds), slabSurface(LOWER_SUPPORT[1])])
    const upper = build([slabSurface(UPPER_SUPPORT)])
    return {
      route(from: Place, to: Place, blocked: boolean): GroundRoute {
        if (from.floor !== to.floor) return { status: 'unreachable', reason: 'floor-mismatch', points: [], metres: null }
        if (Math.abs(from.point[1] - from.floor * 3) > .2 || Math.abs(to.point[1] - to.floor * 3) > .2) {
          return { status: 'unreachable', reason: 'floor-mismatch', points: [], metres: null }
        }
        const nav = from.floor ? upper : blocked ? obstructed : lower
        const result: Route = nav.route(from.point, to.point)
        if (result.status !== 'complete') return { status: 'unreachable', reason: 'no-complete-route', points: [], metres: null }
        if (!routeEndsAt(result.points, to) || !routeEndsAt(result.points.slice(0, 1), from)) {
          return { status: 'unreachable', reason: 'endpoint-mismatch', points: [], metres: null }
        }
        const points = [from.point, ...result.points.slice(1, -1), to.point]
        return { status: 'complete', points, metres: pathLength(points) }
      },
      dispose
    }
  } catch (error) {
    dispose()
    throw error
  }
}

export type DeliveryMap = Awaited<ReturnType<typeof openDeliveryMap>>
