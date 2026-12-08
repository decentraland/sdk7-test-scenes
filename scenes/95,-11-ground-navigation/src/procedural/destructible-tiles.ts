import * as navcat from 'navcat'
import * as detour from 'recast-navigation'
import { createDetourNavigatorFromMesh } from '../navmesh/detour-query'
import { initializeDetour } from '../navmesh/detour-runtime'
import { toRecastGeometry } from '../navmesh/geometry'
import type { Backend, Navigation, Surface } from '../navmesh/types'
import { createNavcatNavigatorFromMesh } from '../navigation'
import type { Rect } from './clearance'

const cell = .05
const tileEdge = 2
const tileCells = tileEdge / cell
const walkHeight = 28
const walkClimb = 2
const contourError = .15
const maxEdgeLength = 80
const maxVertices = 6
const detailSpacing = .25
const detailError = .05

type Tile = { x: number; row: number; bounds: Rect }
type TileInput = { tile: Tile; indices: number[] }
type Bake = { inputs: TileInput[]; positions: Float32Array }
type Profile = { voxels: number; border: number; size: number; radius: number }
type Mesh = Navigation & { replace(bake: Bake): void }

function intersects([ax, az, bx, bz]: Rect, [cx, cz, dx, dz]: Rect, border = 0) {
  return ax <= dx + border && bx >= cx - border && az <= dz + border && bz >= cz - border
}

function tileGrid([x0, z0, x1, z1]: Rect) {
  const columns = Math.ceil((x1 - x0) / tileEdge)
  const rows = Math.ceil((z1 - z0) / tileEdge)
  const tiles: Tile[] = []
  for (let row = 0; row < rows; row++) {
    for (let x = 0; x < columns; x++) {
      const left = x0 + x * tileEdge
      // Both rasterizers reflect Z. Rows count from the larger scene Z.
      const far = z1 - row * tileEdge
      tiles.push({ x, row, bounds: [left, far - tileEdge, left + tileEdge, far] })
    }
  }
  return tiles
}

function inputsFor(surfaces: readonly Surface[], tiles: readonly Tile[], padding: number): Bake {
  const { positions, indices } = toRecastGeometry(surfaces)
  for (let y = 1; y < positions.length; y += 3) {
    if (positions[y] !== 0) throw new RangeError('Destructible tile surfaces must use deck-local y = 0.')
  }
  const inputs = tiles.map((tile) => ({ tile, indices: [] as number[] }))
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3
    const triangle: Rect = [
      Math.min(positions[a], positions[b], positions[c]),
      -Math.max(positions[a + 2], positions[b + 2], positions[c + 2]),
      Math.max(positions[a], positions[b], positions[c]),
      -Math.min(positions[a + 2], positions[b + 2], positions[c + 2])
    ]
    for (const input of inputs) {
      if (intersects(triangle, input.tile.bounds, padding)) {
        input.indices.push(indices[i], indices[i + 1], indices[i + 2])
      }
    }
  }
  return { inputs, positions }
}

function rasterBounds(tile: Tile, border: number): [number, number, number, number, number, number] {
  const [x0, z0, x1, z1] = tile.bounds
  const pad = border * cell
  return [x0 - pad, 0, -z1 - pad, x1 + pad, 0, -z0 + pad]
}

function buildNavcatTile({ tile, indices }: TileInput, positions: Float32Array, profile: Profile) {
  if (!indices.length) return
  const context = navcat.BuildContext.create()
  const { size, border, voxels, radius } = profile
  const field = navcat.createHeightfield(size, size, rasterBounds(tile, border), cell, cell)
  const areas = new Uint8Array(indices.length / 3)
  navcat.markWalkableTriangles(positions, indices, areas, 40)
  navcat.rasterizeTriangles(context, field, positions, indices, areas, walkClimb)
  navcat.filterLowHangingWalkableObstacles(field, walkClimb)
  navcat.filterLedgeSpans(field, walkHeight, walkClimb)
  navcat.filterWalkableLowHeightSpans(field, walkHeight)
  const compact = navcat.buildCompactHeightfield(context, walkHeight, walkClimb, field)
  navcat.erodeWalkableArea(voxels, compact)
  navcat.buildDistanceField(compact)
  navcat.buildRegions(context, compact, border, 1, 1)
  const contours = navcat.buildContours(context, compact, contourError, maxEdgeLength, navcat.ContourBuildFlags.CONTOUR_TESS_WALL_EDGES)
  const polygons = navcat.buildPolyMesh(context, contours, maxVertices)
  if (!polygons.nPolys) return
  for (let i = 0; i < polygons.nPolys; i++) {
    if (polygons.areas[i] === navcat.WALKABLE_AREA) polygons.areas[i] = 0
    if (polygons.areas[i] === 0) polygons.flags[i] = 1
  }
  const detail = navcat.buildPolyMeshDetail(context, polygons, compact, detailSpacing, detailError)
  const data = navcat.polyMeshToTilePolys(polygons)
  return navcat.buildTile({
    ...data,
    ...navcat.polyMeshDetailToTileDetailMesh(data.polys, detail),
    bounds: polygons.bounds, tileX: tile.x, tileY: tile.row, tileLayer: 0,
    cellSize: cell, cellHeight: cell, walkableHeight: walkHeight * cell, walkableClimb: walkClimb * cell, walkableRadius: radius
  })
}

function makeNavcatMesh(bounds: Rect, profile: Profile): Mesh {
  const mesh = navcat.createNavMesh()
  mesh.origin = [bounds[0], 0, -bounds[3]]
  mesh.tileWidth = mesh.tileHeight = tileEdge
  const navigator = createNavcatNavigatorFromMesh(mesh)
  return {
    ...navigator,
    replace({ inputs, positions }) {
      const replacements = inputs.map((input) => buildNavcatTile(input, positions, profile))
      for (const [i, { tile }] of inputs.entries()) {
        const next = replacements[i]
        if (next) navcat.addTile(mesh, next)
        else navcat.removeTile(mesh, tile.x, tile.row, 0)
      }
    },
    dispose() {}
  }
}

function buildDetourTile(
  { tile, indices }: TileInput, positions: detour.FloatArray, context: detour.RecastBuildContext, profile: Profile
) {
  if (!indices.length) return
  const { size, border, voxels, radius } = profile
  const [x0, y0, z0, x1, y1, z1] = rasterBounds(tile, border)
  const tris = new detour.IntArray()
  const areas = new detour.UnsignedCharArray()
  const heightfield = detour.allocHeightfield()
  const compact = detour.allocCompactHeightfield()
  const contours = detour.allocContourSet()
  const polygons = detour.allocPolyMesh()
  const detail = detour.allocPolyMeshDetail()
  const parameters = new detour.NavMeshCreateParams()
  const requireSuccess = (success: boolean, step: string) => {
    if (!success) throw new Error('Detour ' + step + ' failed at tile ' + tile.x + ',' + tile.row + '.')
  }
  try {
    tris.copy(indices)
    areas.resize(indices.length / 3)
    requireSuccess(detour.createHeightfield(context, heightfield, size, size, [x0, y0, z0], [x1, y1, z1], cell, cell), 'heightfield creation')
    detour.markWalkableTriangles(context, 40, positions, positions.size / 3, tris, areas.size, areas)
    requireSuccess(detour.rasterizeTriangles(context, positions, positions.size / 3, tris, areas, areas.size, heightfield, walkClimb), 'rasterization')
    detour.filterLowHangingWalkableObstacles(context, walkClimb, heightfield)
    detour.filterLedgeSpans(context, walkHeight, walkClimb, heightfield)
    detour.filterWalkableLowHeightSpans(context, walkHeight, heightfield)
    requireSuccess(detour.buildCompactHeightfield(context, walkHeight, walkClimb, heightfield, compact), 'compact heightfield build')
    requireSuccess(detour.erodeWalkableArea(context, voxels, compact), 'erosion')
    requireSuccess(detour.buildDistanceField(context, compact), 'distance field build')
    requireSuccess(detour.buildRegions(context, compact, border, 1, 1), 'region build')
    requireSuccess(detour.buildContours(context, compact, contourError, maxEdgeLength, contours, detour.Recast.RC_CONTOUR_TESS_WALL_EDGES), 'contour build')
    requireSuccess(detour.buildPolyMesh(context, contours, maxVertices, polygons), 'polygon build')
    if (!polygons.npolys()) return
    requireSuccess(detour.buildPolyMeshDetail(context, polygons, compact, detailSpacing, detailError, detail), 'detail mesh build')
    for (let i = 0; i < polygons.npolys(); i++) {
      if (polygons.areas(i) === detour.Recast.RC_WALKABLE_AREA) polygons.setAreas(i, 0)
      if (polygons.areas(i) === 0) polygons.setFlags(i, 1)
    }
    parameters.setPolyMeshCreateParams(polygons)
    parameters.setPolyMeshDetailCreateParams(detail)
    parameters.setWalkableHeight(walkHeight * cell)
    parameters.setWalkableClimb(walkClimb * cell)
    parameters.setWalkableRadius(radius)
    parameters.setCellSize(cell)
    parameters.setCellHeight(cell)
    parameters.setBuildBvTree(true)
    parameters.setTileX(tile.x)
    parameters.setTileY(tile.row)
    const result = detour.createNavMeshData(parameters)
    if (!result.success) result.navMeshData.destroy()
    requireSuccess(result.success, 'tile creation')
    return result.navMeshData
  } finally {
    parameters.destroy()
    detour.freePolyMeshDetail(detail)
    detour.freePolyMesh(polygons)
    detour.freeContourSet(contours)
    detour.freeCompactHeightfield(compact)
    detour.freeHeightfield(heightfield)
    areas.destroy()
    tris.destroy()
  }
}

function makeDetourMesh(bounds: Rect, profile: Profile, tileCount: number): Mesh {
  const mesh = new detour.NavMesh()
  const params = detour.NavMeshParams.create({
    orig: { x: bounds[0], y: 0, z: -bounds[3] }, tileWidth: tileEdge, tileHeight: tileEdge,
    maxTiles: 2 ** Math.ceil(Math.log2(tileCount)), maxPolys: 1024
  })
  let navigation: Navigation
  try {
    if (!mesh.initTiled(params)) throw new Error('Could not initialize the Detour floor.')
    navigation = createDetourNavigatorFromMesh(mesh)
  } catch (error) {
    mesh.destroy()
    throw error
  } finally {
    detour.Raw.destroy(params.raw)
  }

  const buffers = new Map<Tile, detour.UnsignedCharArray>()
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    navigation.dispose()
    for (const data of buffers.values()) data.destroy()
    buffers.clear()
  }
  function install({ x, row }: Tile, data?: detour.UnsignedCharArray) {
    const reference = mesh.getTileRefAt(x, row, 0)
    if (reference) {
      detour.Raw.destroy(mesh.removeTile(reference).raw)
      if (mesh.getTileRefAt(x, row, 0)) throw new Error('Could not remove Detour tile ' + x + ',' + row + '.')
    }
    // With flags 0, the caller keeps each native buffer alive until the tile is removed.
    if (data && !detour.statusSucceed(mesh.addTile(data, 0, 0).status)) {
      throw new Error('Could not add Detour tile ' + x + ',' + row + '.')
    }
  }

  return {
    route: navigation.route,
    replace({ inputs, positions }) {
      if (disposed) throw new Error('The Detour floor is disposed.')
      const vertices = new detour.FloatArray()
      const context = new detour.RecastBuildContext(false)
      const prepared: ReturnType<typeof buildDetourTile>[] = []
      let installed = 0, published = false
      try {
        vertices.copy(positions)
        for (const input of inputs) prepared.push(buildDetourTile(input, vertices, context, profile))
        try {
          for (const [i, { tile }] of inputs.entries()) {
            installed++
            install(tile, prepared[i])
          }
        } catch (error) {
          try {
            for (let i = 0; i < installed; i++) {
              const { tile } = inputs[i]
              install(tile, buffers.get(tile))
            }
          } catch (rollback) {
            // The mesh may still refer to staged native buffers.
            dispose()
            throw new Error('The Detour floor could not restore its previous tiles: ' + String(rollback))
          }
          throw error
        }
        for (const [i, { tile }] of inputs.entries()) {
          buffers.get(tile)?.destroy()
          const data = prepared[i]
          if (data) buffers.set(tile, data)
          else buffers.delete(tile)
        }
        published = true
      } finally {
        if (!published) for (const data of prepared) data?.destroy()
        context.destroy()
        vertices.destroy()
      }
    },
    dispose
  }
}

export async function openDestructibleRaster(
  backend: Backend, kind: 'dirty' | 'full', bounds: Rect, surfaces: readonly Surface[], radius: number
) {
  if (backend === 'detour') await initializeDetour()
  if (!bounds.every(Number.isFinite) || bounds[0] >= bounds[2] || bounds[1] >= bounds[3] || !Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('A destructible floor needs positive bounds and a positive radius.')
  }
  const tiles = tileGrid(bounds)
  // Contour simplification can cut a corner by a fraction of a voxel.
  const voxels = Math.ceil(radius / cell) + 2
  const border = voxels + 3
  const profile = { voxels, border, size: tileCells + 2 * border, radius: voxels * cell }
  const padding = border * cell
  const empty = () => backend === 'navcat' ? makeNavcatMesh(bounds, profile) : makeDetourMesh(bounds, profile, tiles.length)
  function fresh(faces: readonly Surface[]) {
    const next = empty()
    try {
      next.replace(inputsFor(faces, tiles, padding))
      return next
    } catch (error) {
      next.dispose()
      throw error
    }
  }
  let mesh = fresh(surfaces)
  let disposed = false
  return {
    update(faces: readonly Surface[], dirty: readonly Rect[]) {
      if (disposed) throw new Error('Destructible floor is disposed.')
      if (kind === 'full') {
        const next = fresh(faces)
        mesh.dispose()
        mesh = next
        return { rebuilt: tiles.length, total: tiles.length }
      }
      const affected = tiles.filter(({ bounds: tile }) => dirty.some((change) => intersects(change, tile, padding)))
      if (affected.length) mesh.replace(inputsFor(faces, affected, padding))
      return { rebuilt: affected.length, total: tiles.length }
    },
    route: (...args: Parameters<Navigation['route']>) => {
      if (disposed) throw new Error('Destructible floor is disposed.')
      return mesh.route(...args)
    },
    dispose() {
      if (disposed) return
      disposed = true
      mesh.dispose()
    }
  }
}
