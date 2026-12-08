import {
  addTile, BuildContext, buildCompactHeightfield, buildContours, buildDistanceField, buildPolyMesh,
  buildPolyMeshDetail, buildRegions, buildTile, ContourBuildFlags, createHeightfield, erodeWalkableArea,
  filterLedgeSpans, filterLowHangingWalkableObstacles, filterWalkableLowHeightSpans, getTileAt,
  markWalkableTriangles, NULL_AREA, polyMeshDetailToTileDetailMesh, polyMeshToTilePolys, rasterizeBox,
  rasterizeTriangles, removeTile, WALKABLE_AREA, type Box3, type Heightfield, type HeightfieldSpan, type NavMeshTile
} from 'navcat'
import { generateTiledNavMesh } from 'navcat/blocks'
import { NAVIGATION_BAKE, toRecastGeometry } from '../navmesh/geometry'
import { createNavcatNavigatorFromMesh } from '../navigation'
import { AGENT_RADII, roundSurfaces, slabSurface, type Profile, type Round } from './layout'

export type PassageEdit = 'obstacle' | 'gap'
export const ROUND_TILE_VOXELS = 17

type TileColumn = { x: number; z: number; base: Heightfield }

function copySpans(span: HeightfieldSpan | null) {
  let result: HeightfieldSpan | null = null
  let tail: HeightfieldSpan | null = null
  for (; span; span = span.next) {
    const copy: HeightfieldSpan = { min: span.min, max: span.max, area: span.area, next: null }
    if (tail) tail.next = copy
    else result = copy
    tail = copy
  }
  return result
}

export function openRetainedTiles(round: Round, profile: Profile) {
  const radius = AGENT_RADII[profile]
  const { cellSize, cellHeight, height, climb, slope, minRegionSize, mergeRegionSize,
    maxEdgeLength, maxVerticesPerPoly, maxSimplificationError, detailSampleDistanceVoxels,
    detailSampleErrorVoxels } = NAVIGATION_BAKE
  const radiusVoxels = Math.ceil(radius / cellSize)
  const heightVoxels = Math.ceil(height / cellHeight)
  const climbVoxels = Math.round(climb / cellHeight)
  const border = radiusVoxels + 3
  const padding = border * cellSize
  const size = ROUND_TILE_VOXELS * cellSize
  const compactSize = ROUND_TILE_VOXELS + 2 * border
  const local = toRecastGeometry(roundSurfaces(round, true))
  const gate = toRecastGeometry([slabSurface(round.gate)])
  const gateAreas = new Uint8Array(gate.indices.length / 3)
  markWalkableTriangles(gate.positions, gate.indices, gateAreas, slope)

  // The removable support is separate from the immutable voxel base.
  const { navMesh, intermediates } = generateTiledNavMesh(local, {
    cellSize, cellHeight, tileSizeVoxels: ROUND_TILE_VOXELS, tileSizeWorld: size,
    walkableRadiusVoxels: radiusVoxels, walkableRadiusWorld: radius,
    walkableClimbVoxels: climbVoxels, walkableClimbWorld: climb,
    walkableHeightVoxels: heightVoxels, walkableHeightWorld: height,
    walkableSlopeAngleDegrees: slope, borderSize: border, minRegionArea: minRegionSize ** 2,
    mergeRegionArea: mergeRegionSize ** 2, maxEdgeLength, maxVerticesPerPoly, maxSimplificationError,
    detailSampleDistance: cellSize * detailSampleDistanceVoxels, detailSampleMaxError: cellHeight * detailSampleErrorVoxels
  })
  const { x0, x1, z0, z1, y0, y1 } = round.gate
  const [minX, minY, minZ, maxX, maxY, maxZ] = intermediates.inputBounds
  const areaIds = new Uint8Array(local.indices.length / 3)
  markWalkableTriangles(local.positions, local.indices, areaIds, slope)
  const columns: TileColumn[] = []
  for (let x = 0; x < Math.ceil((maxX - minX) / size); x++) {
    for (let z = 0; z < Math.ceil((maxZ - minZ) / size); z++) {
      const X = minX + x * size
      const Z = minZ + z * size
      const bounds: Box3 = [X - padding, minY, Z - padding, X + size + padding, maxY, Z + size + padding]
      if (bounds[3] < x0 || bounds[0] > x1 || bounds[5] < -z1 || bounds[2] > -z0) continue
      const base = createHeightfield(compactSize, compactSize, bounds, cellSize, cellHeight)
      rasterizeTriangles(BuildContext.create(), base, local.positions, local.indices, areaIds, climbVoxels)
      columns.push({ x, z, base })
    }
  }
  if (!columns.length) throw new Error('No retained columns cover the editable passage.')

  function rebuild(column: TileColumn, closed: boolean, edit: PassageEdit) {
    const ctx = BuildContext.create()
    const field = { ...column.base, spans: column.base.spans.map(copySpans) }
    if (!closed || edit === 'obstacle') {
      rasterizeTriangles(ctx, field, gate.positions, gate.indices, gateAreas, climbVoxels)
    }
    if (closed && edit === 'obstacle') {
      rasterizeBox(field, [(x0 + x1) / 2, (y0 + y1) / 2 + .35, -(z0 + z1) / 2],
        [[(x1 - x0) / 2, 0, 0], [0, 1, 0], [0, 0, (z1 - z0) / 2]], NULL_AREA, climbVoxels, ctx)
    }
    filterLowHangingWalkableObstacles(field, climbVoxels)
    filterLedgeSpans(field, heightVoxels, climbVoxels)
    filterWalkableLowHeightSpans(field, heightVoxels)
    const compact = buildCompactHeightfield(ctx, heightVoxels, climbVoxels, field)
    erodeWalkableArea(radiusVoxels, compact)
    buildDistanceField(compact)
    buildRegions(ctx, compact, border, minRegionSize ** 2, mergeRegionSize ** 2)
    const contours = buildContours(ctx, compact, maxSimplificationError, maxEdgeLength, ContourBuildFlags.CONTOUR_TESS_WALL_EDGES)
    const polyMesh = buildPolyMesh(ctx, contours, maxVerticesPerPoly)
    if (!polyMesh.nPolys) return
    for (let i = 0; i < polyMesh.nPolys; i++) {
      if (polyMesh.areas[i] === WALKABLE_AREA) polyMesh.areas[i] = 0
      if (polyMesh.areas[i] === 0) polyMesh.flags[i] = 1
    }
    const polyData = polyMeshToTilePolys(polyMesh)
    const detail = buildPolyMeshDetail(ctx, polyMesh, compact,
      cellSize * detailSampleDistanceVoxels, cellHeight * detailSampleErrorVoxels)
    return buildTile({
      ...polyData, ...polyMeshDetailToTileDetailMesh(polyData.polys, detail), bounds: polyMesh.bounds,
      tileX: column.x, tileY: column.z, tileLayer: 0, cellSize, cellHeight,
      walkableHeight: height, walkableClimb: climb, walkableRadius: radius
    })
  }

  function publish(results: Array<NavMeshTile | undefined>) {
    for (const { x, z } of columns) {
      if (getTileAt(navMesh, x, z, 0)) removeTile(navMesh, x, z, 0)
    }
    for (const tile of results) {
      if (tile) addTile(navMesh, tile)
    }
  }

  publish(columns.map((column) => rebuild(column, false, 'gap')))
  let pending: { closed: boolean; edit: PassageEdit; tiles: Array<NavMeshTile | undefined> } | undefined
  let appliedColumns = 0
  return {
    navigator: createNavcatNavigatorFromMesh(navMesh),
    request(closed: boolean, edit: PassageEdit) {
      pending = { closed, edit, tiles: [] }
    },
    update() {
      if (!pending) return true
      pending.tiles.push(rebuild(columns[pending.tiles.length], pending.closed, pending.edit))
      if (pending.tiles.length < columns.length) return false
      publish(pending.tiles)
      appliedColumns = pending.tiles.length
      pending = undefined
      return true
    },
    get counts() {
      return { retainedColumns: columns.length, appliedColumns, totalTiles: Object.keys(navMesh.tiles).length }
    }
  }
}
