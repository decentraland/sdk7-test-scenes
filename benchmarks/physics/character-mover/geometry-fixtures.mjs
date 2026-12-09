import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [executable, lab] = process.argv.slice(2)
assert(executable && lab, 'Usage: node geometry-fixtures.mjs <geometry executable> <Ground Navigation Lab>')

const extractor = pathToFileURL(resolve(lab, 'tools/navmesh/glb-surfaces.mjs'))
const { collectGlbSurfaces } = await import(extractor.href)

function namedRampInstances(file) {
  // The Lab's mirrored-ramp GLB has unnamed instances of a mesh called "ramp".
  // Name only those instances in the in-memory JSON chunk for the Lab extractor.
  // The original model and its vertex, index and transform data are untouched.
  const jsonEnd = 20 + file.readUInt32LE(12)
  const document = JSON.parse(file.toString('utf8', 20, jsonEnd))
  const instances = document.nodes.filter(node => document.meshes[node.mesh]?.name === 'ramp')
  assert.equal(instances.length, 2)
  for (const node of instances) node.name = 'ramp'
  const json = Buffer.from(JSON.stringify(document))
  const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20)
  json.copy(padded)
  const starts = Buffer.from(file.subarray(0, 20))
  const binaryChunk = file.subarray(jsonEnd)
  starts.writeUInt32LE(starts.length + padded.length + binaryChunk.length, 8)
  starts.writeUInt32LE(padded.length, 12)
  return Buffer.concat([starts, padded, binaryChunk])
}

function runFixture(option, geometry, expectedVertexCount, expectedIndexCount) {
  const input = geometry.map(({ vertices, triangles }) => {
    assert.equal(vertices.length, expectedVertexCount)
    assert.equal(triangles.length, expectedIndexCount)
    return `${vertices.map(vertex => vertex.join(' ')).join('\n')}\n${triangles.join(' ')}\n`
  }).join('')
  const run = spawnSync(executable, [option], { encoding: 'utf8', input, windowsHide: true })
  if (run.error) throw run.error
  process.stdout.write(run.stdout)
  process.stderr.write(run.stderr)
  assert.equal(run.status, 0, `GLB collision fixture failed: ${option}`)
}

const rampAsset = 'models/procedural-glb/ramp.glb'
const { surfaces: [ramp, ...extraRamps] } = collectGlbSurfaces(await readFile(join(lab, rampAsset)), ['ramp'])
assert.equal(extraRamps.length, 0)
console.log(JSON.stringify({ scenario: 'lab-glb-ramp', input: { asset: rampAsset, ...ramp } }))
runFixture('--glb-ramp', [ramp], 4, 6)

const mirroredAsset = 'models/recipe-creator-geometry/mirrored-ramp.glb'
const { surfaces: mirrored } = collectGlbSurfaces(namedRampInstances(await readFile(join(lab, mirroredAsset))), ['ramp'])
assert.equal(mirrored.length, 2)
const placed = mirrored.map(({ vertices, triangles }) => ({
  vertices: vertices.map(([x, y, z]) => [6 + z, 0.2 + y, 10 - x]),
  triangles,
}))
console.log(JSON.stringify({ scenario: 'lab-glb-mirrored', input: { asset: mirroredAsset, meshes: placed } }))
runFixture('--glb-mirrored', placed, 4, 6)

const maskAsset = 'models/recipe-authoring/glass-wall.glb'
const maskFile = await readFile(join(lab, maskAsset))
const masks = ['glass', 'barrier_collider'].map(name => {
  const { surfaces: [surface, ...extra] } = collectGlbSurfaces(maskFile, [name])
  assert.equal(extra.length, 0)
  return {
    name,
    vertices: surface.vertices.map(([x, y, z]) => [4 + x, y, 3 + z]),
    triangles: surface.triangles,
  }
})
console.log(JSON.stringify({ scenario: 'lab-glb-collision-masks', input: { asset: maskAsset, meshes: masks } }))
runFixture('--glb-masks', masks, 8, 36)
