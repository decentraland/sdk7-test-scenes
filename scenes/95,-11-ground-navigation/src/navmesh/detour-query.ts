import { Detour, NavMeshQuery, Raw, type NavMesh, type Vector3 } from 'recast-navigation'
import { SNAP_EXTENTS, withinSnap, type Navigator } from './geometry'
import type { Point } from './types'

// dtStraightPathOptions. Keep ramp height changes at polygon crossings.
const ALL_CROSSINGS = 2

export function toDetour([x, y, z]: Point): Vector3 {
  return { x, y, z: -z }
}

export function fromDetour({ x, y, z }: Vector3): Point {
  return [x, y, -z]
}

function withinDetourSnap(point: Point, [x, y, z]: Point, snapExtents: Point): boolean {
  // Detour projects float32 coordinates. A zero horizontal snap should allow the same native position.
  return withinSnap(point, [Math.fround(x), y, Math.fround(z)], snapExtents)
}

export function findDetourEndpoint(query: NavMeshQuery, point: Point, snapExtents: Point = SNAP_EXTENTS) {
  const [x, y, z] = snapExtents
  const nearest = query.findNearestPoly(toDetour(point), { halfExtents: { x, y, z } })
  return nearest.success && nearest.nearestRef && withinDetourSnap(fromDetour(nearest.nearestPoint), point, snapExtents)
    ? nearest
    : undefined
}

export type DetourQueryLimits = { maxNodes?: number; maxPathPolys?: number; maxStraightPathPoints?: number }

// On success the navigator owns the mesh and releases it on dispose().
export function createDetourNavigatorFromMesh(
  mesh: NavMesh,
  configure?: (filter: NavMeshQuery['defaultFilter']) => void,
  limits: DetourQueryLimits = {},
  snapExtents: Point = SNAP_EXTENTS,
): Navigator & { dispose(): void } {
  const query = new NavMeshQuery(mesh, { maxNodes: limits.maxNodes })
  const releaseQuery = () => {
    Raw.destroy(query.defaultFilter.raw)
    query.destroy()
  }
  try {
    configure?.(query.defaultFilter)
  } catch (error) {
    releaseQuery()
    throw error
  }
  let disposed = false

  return {
    route(start, goal) {
      if (disposed) throw new Error('Navigation has been disposed.')
      const from = findDetourEndpoint(query, start, snapExtents)
      const to = findDetourEndpoint(query, goal, snapExtents)
      if (!from || !to) return { status: 'unreachable', points: [] }

      const { success, polys } = query.findPath(
        from.nearestRef,
        to.nearestRef,
        from.nearestPoint,
        to.nearestPoint,
        { maxPathPolys: limits.maxPathPolys },
      )
      try {
        if (!success || !polys.size || polys.get(polys.size - 1) !== to.nearestRef) {
          return { status: 'unreachable', points: [] }
        }
        const straight = query.findStraightPath(from.nearestPoint, to.nearestPoint, polys, {
          straightPathOptions: ALL_CROSSINGS,
          maxStraightPathPoints: limits.maxStraightPathPoints,
        })
        try {
          if (!straight.success || !straight.straightPathCount ||
              !(straight.straightPathFlags.get(straight.straightPathCount - 1) & Detour.DT_STRAIGHTPATH_END)) {
            return { status: 'unreachable', points: [] }
          }
          const points: Point[] = []
          for (let i = 0; i < straight.straightPathCount * 3; i += 3) {
            const vertices = straight.straightPath
            points.push([vertices.get(i), vertices.get(i + 1), -vertices.get(i + 2)])
          }
          const end = points[points.length - 1]
          if (!withinDetourSnap(end, goal, snapExtents)) {
            return { status: 'unreachable', points: [] }
          }
          return { status: 'complete', points }
        } finally {
          straight.straightPath.destroy()
          straight.straightPathFlags.destroy()
          straight.straightPathRefs.destroy()
        }
      } finally {
        polys.destroy()
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      releaseQuery()
      mesh.destroy()
    },
  }
}
