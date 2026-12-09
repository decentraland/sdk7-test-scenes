import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [executable, lab] = process.argv.slice(2)
assert(executable && lab, 'Usage: node geometry-fixtures.mjs <geometry executable> <Ground Navigation Lab>')

const asset = 'models/procedural-glb/ramp.glb'
const extractor = pathToFileURL(resolve(lab, 'tools/navmesh/glb-surfaces.mjs'))
const { collectGlbSurfaces } = await import(extractor.href)
const { surfaces } = collectGlbSurfaces(await readFile(join(lab, asset)), ['ramp'])
assert.equal(surfaces.length, 1)
const [{ vertices, triangles }] = surfaces
assert.equal(vertices.length, 4)
assert.equal(triangles.length, 6)
console.log(JSON.stringify({ scenario: 'lab-glb-ramp', input: { asset, vertices, triangles } }))

const run = spawnSync(executable, ['--glb-ramp'], {
  encoding: 'utf8',
  input: `${vertices.map(vertex => vertex.join(' ')).join('\n')}\n${triangles.join(' ')}\n`,
  windowsHide: true,
})
if (run.error) throw run.error
process.stdout.write(run.stdout)
process.stderr.write(run.stderr)
process.exitCode = run.status ?? 1
