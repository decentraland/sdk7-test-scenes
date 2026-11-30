import {
  createDefaultQueryFilter, createFindNearestPolyResult, createSlicedNodePathQuery, DEFAULT_QUERY_FILTER,
  finalizeSlicedFindNodePath, findNearestPoly, findNodePath, findStraightPath, FindStraightPathOptions,
  getNodeByRef, getNodeByTileAndPoly, initSlicedFindNodePath, SlicedFindNodePathInitFlags,
  SlicedFindNodePathStatusFlags, updateSlicedFindNodePath
} from 'navcat'
import { floor } from '../../tools/catalog/ground'
import { nativePoint, navcatTiles } from '../../tools/catalog/native-tiles'

const mesh = navcatTiles([floor(0, 12, 0, 6)])
for (const tile of Object.values(mesh.tiles)) {
  if (tile.tileY !== 2 || (tile.tileX !== 2 && tile.tileX !== 3)) continue
  tile.polys.forEach((poly, i) => {
    poly.area = 2
    getNodeByTileAndPoly(mesh, tile, i).area = 2
  })
}
const from = findNearestPoly(createFindNearestPolyResult(), mesh, nativePoint([1, 0, 1]), [0.3, 0.3, 0.3], DEFAULT_QUERY_FILTER)
const to = findNearestPoly(createFindNearestPolyResult(), mesh, nativePoint([11, 0, 1]), [0.3, 0.3, 0.3], DEFAULT_QUERY_FILTER)
for (const weight of [1, 20]) {
  const filter = createDefaultQueryFilter()
  const distance = filter.getCost
  filter.getCost = (a, b, nav, previous, current, next) =>
    distance(a, b, nav, previous, current, next) * (getNodeByRef(nav, current).area === 2 ? weight : 1)
  const sliced = createSlicedNodePathQuery()
  initSlicedFindNodePath(mesh, sliced, from.nodeRef, to.nodeRef, from.position, to.position,
    filter, SlicedFindNodePathInitFlags.ANY_ANGLE)
  // Use the same shortcut distance as findNodePath to isolate corridor reconstruction.
  sliced.raycastLimitSqr = 30 ** 2
  for (let i = 0; i < 10 && sliced.status === SlicedFindNodePathStatusFlags.IN_PROGRESS; i++) {
    updateSlicedFindNodePath(mesh, sliced, 64)
  }
  const slicedResult = finalizeSlicedFindNodePath(mesh, sliced)
  const vanilla = findNodePath(mesh, from.nodeRef, to.nodeRef, from.position, to.position, filter)
  const anyAngle = findNodePath(mesh, from.nodeRef, to.nodeRef, from.position, to.position, filter, { raycastDistance: 30 })
  for (const [mode, path] of [['astar', vanilla.path], ['any-angle', anyAngle.path], ['sliced', slicedResult.path]] as const) {
    const straight = findStraightPath(mesh, from.position, to.position, path, null, FindStraightPathOptions.ALL_CROSSINGS)
    console.log(JSON.stringify({ weight, mode, corridorLength: path.length, corridorHasGoal: path.at(-1) === to.nodeRef,
      reachesGoal: straight.success && Math.abs((straight.path.at(-1)?.position[0] ?? 0) - to.position[0]) < 0.05,
      avoidsExpensiveRegion: straight.path.some(({ position }) => position[2] < -1.95) }))
  }
}
