import { addTile, buildTile, createNavMesh, polygonsToNavMeshTilePolys, polysToTileDetailMesh, type NavMeshTileParams } from 'navcat'
import { NAVIGATION_BAKE, reflectZ } from '../navmesh/geometry'
import type { Point } from '../navmesh/types'
import { AGENT_RADII, ROOM_SLABS, slabSurface, type Profile } from './layout'

export function createDirectRoom(profile: Profile) {
  const radius = AGENT_RADII[profile]
  const [leftRoom, rightFront, rightBack] = ROOM_SLABS
  const left = leftRoom.x0 + radius
  const right = rightFront.x1 - radius
  const seam = leftRoom.x1 - radius
  const cuts = [leftRoom.z0 + radius, rightFront.z1 - radius, rightBack.z0 + radius, leftRoom.z1 - radius]
  const vertices: Point[] = []
  const indices = new Map<string, number>()
  const polygons = [[left, seam, cuts[0], cuts[1]], [seam, right, cuts[0], cuts[1]],
    [left, seam, cuts[1], cuts[2]], [left, seam, cuts[2], cuts[3]], [seam, right, cuts[2], cuts[3]]]
    .map(([x0, x1, z0, z1]) => ({
      vertices: slabSurface({ x0, x1, z0, z1, y0: 0, y1: 0 }).vertices.map((point) => {
        const key = point.join(',')
        const shared = indices.get(key)
        if (shared !== undefined) return shared
        const index = vertices.length
        vertices.push(point)
        indices.set(key, index)
        return index
      })
    }))
  return createPlanarNavMesh(vertices, polygons.map((polygon) => polygon.vertices), radius)
}

export function createPlanarNavMesh(points: readonly Point[], polygons: readonly number[][], radius: number) {
  const reflected = points.map(reflectZ)
  const xs = reflected.map((point) => point[0])
  const zs = reflected.map((point) => point[2])
  const bounds: NavMeshTileParams['bounds'] = [Math.min(...xs), -.1, Math.min(...zs), Math.max(...xs), .1, Math.max(...zs)]
  const paths = polygonsToNavMeshTilePolys(polygons.map((polygon) => ({
    area: 0, flags: 1, vertices: polygon.slice().reverse()
  })), reflected.flat(), 0, bounds)
  const mesh = createNavMesh()
  mesh.origin = [bounds[0], 0, bounds[2]]
  mesh.tileWidth = bounds[3] - bounds[0]
  mesh.tileHeight = bounds[5] - bounds[2]
  addTile(mesh, buildTile({
    ...paths, ...polysToTileDetailMesh(paths.polys), bounds,
    tileX: 0, tileY: 0, tileLayer: 0,
    cellSize: NAVIGATION_BAKE.cellSize, cellHeight: NAVIGATION_BAKE.cellHeight,
    walkableHeight: NAVIGATION_BAKE.height, walkableClimb: NAVIGATION_BAKE.climb, walkableRadius: radius
  }))
  return mesh
}
