import { addTile, buildTile, createNavMesh, polygonsToNavMeshTilePolys, polysToTileDetailMesh, type NavMeshTileParams } from 'navcat'
import { NAVIGATION_BAKE, reflectZ } from '../navmesh/geometry'
import { AGENT_RADII, ROOM_SLABS, slabSurface, type Profile } from './layout'

export function createDirectRoom(profile: Profile) {
  const radius = AGENT_RADII[profile]
  const [leftRoom, rightFront, rightBack] = ROOM_SLABS
  const left = leftRoom.x0 + radius
  const right = rightFront.x1 - radius
  const seam = leftRoom.x1 - radius
  const cuts = [leftRoom.z0 + radius, rightFront.z1 - radius, rightBack.z0 + radius, leftRoom.z1 - radius]
  const vertices: number[] = []
  const indices = new Map<string, number>()
  const polygons = [[left, seam, cuts[0], cuts[1]], [seam, right, cuts[0], cuts[1]],
    [left, seam, cuts[1], cuts[2]], [left, seam, cuts[2], cuts[3]], [seam, right, cuts[2], cuts[3]]]
    .map(([x0, x1, z0, z1]) => ({
      area: 0, flags: 1,
      vertices: slabSurface({ x0, x1, z0, z1, y0: 0, y1: 0 }).vertices.slice().reverse().map((point) => {
        const vertex = reflectZ(point)
        const key = vertex.join(',')
        const shared = indices.get(key)
        if (shared !== undefined) return shared
        const index = vertices.length / 3
        vertices.push(...vertex)
        indices.set(key, index)
        return index
      })
    }))
  const bounds: NavMeshTileParams['bounds'] = [left, -.1, -cuts[3], right, .1, -cuts[0]]
  const paths = polygonsToNavMeshTilePolys(polygons, vertices, 0, bounds)
  const mesh = createNavMesh()
  mesh.origin = [left, 0, -cuts[3]]
  mesh.tileWidth = right - left
  mesh.tileHeight = cuts[3] - cuts[0]
  addTile(mesh, buildTile({
    ...paths, ...polysToTileDetailMesh(paths.polys), bounds,
    tileX: 0, tileY: 0, tileLayer: 0,
    cellSize: NAVIGATION_BAKE.cellSize, cellHeight: NAVIGATION_BAKE.cellHeight,
    walkableHeight: NAVIGATION_BAKE.height, walkableClimb: NAVIGATION_BAKE.climb, walkableRadius: radius
  }))
  return mesh
}
