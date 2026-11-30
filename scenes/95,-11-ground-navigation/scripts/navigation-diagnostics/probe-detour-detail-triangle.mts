import { init, NavMeshQuery, Raw } from 'recast-navigation'
import { detourPoint, detourTiles } from '../../tools/catalog/native-tiles'
import { floor } from '../../tools/catalog/ground'

await init()
const mesh = detourTiles([floor(0,4,0,6,2), floor(4,8,0,6,2)])
const query = new NavMeshQuery(mesh)
try {
  const poses = [3.98, 4, 4.02].map((x) => detourPoint([x,2,3]))
  const anchors = poses.map((position) => ({
    position, ref: query.findNearestPoly(position, { halfExtents: { x: .3, y: .3, z: .3 } }).nearestRef
  }))
  if (anchors.some(({ ref }) => ref === 0)) throw Error('Missing fixture polygon')
  const sample = () => anchors.map(({ ref, position }) => query.getPolyHeight(ref, position))
  const initial = sample()
  let triangles = 0
  for (const ref of new Set(anchors.map(({ ref }) => ref))) {
    const { tile, poly } = mesh.getTileAndPolyByRef(ref)
    const polyIndex = ref - mesh.getPolyRefBase(tile)
    const detail = tile.detailMeshes(polyIndex)
    for (let i = 0; i < detail.triCount(); i++) {
      const at = 4 * (detail.triBase() + i)
      if (at + 3 >= 4 * tile.header()!.detailTriCount()) throw Error('Fixture triangle outside tile')
      const vertex = tile.detailTris(at)
      if (vertex >= poly.vertCount() + detail.vertCount()) throw Error('Fixture index outside detail')
      tile.raw.set_detailTris(at + 1, vertex)
      tile.raw.set_detailTris(at + 2, vertex)
      if (tile.detailTris(at + 1) !== vertex || tile.detailTris(at + 2) !== vertex) throw Error('Mutation not observed')
      triangles++
    }
  }
  const malformed = sample()
  const result = { triangles, initial, malformed }
  console.log(JSON.stringify(result))
  if (triangles === 0 || initial.some((a) => !a.success || !Number.isFinite(a.height)) ||
    malformed.some((a) => a.success && (!Number.isFinite(a.height) || Math.abs(a.height - 2) >= .15))) {
    process.exitCode = 1
  }
} finally {
  Raw.destroy(query.defaultFilter.raw)
  query.destroy()
  mesh.destroy()
}
