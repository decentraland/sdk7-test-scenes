import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { init } from 'recast-navigation'
import { openNavigation } from '../src/navmesh/detour-runtime'
import { SCENARIOS } from '../src/navmesh/examples/layout'

const [variant, factoryPath, input = 'benchmarks/recorded/history/experiments/detour-ab/detour-runtime-ab-mesh.json'] = process.argv.slice(2)
assert(
  (variant === 'stock' || variant === 'patched') && factoryPath,
  'Usage: pnpm exec tsx scripts/compare-detour-runtime-ab.ts <stock|patched> <factory> [prepared mesh]'
)

const factoryBytes = await readFile(factoryPath)
const { default: factory } = await import(pathToFileURL(resolve(factoryPath)).href)
const meshBytes = await readFile(input)
const mesh = JSON.parse(meshBytes.toString('utf8'))
const startedInit = performance.now()
await init(factory)
const initMs = performance.now() - startedInit
const startedImport = performance.now()
const navigation = await openNavigation(mesh)
const importMs = performance.now() - startedImport
const [upper, , , island] = SCENARIOS
const cases = [upper, island]
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

try {
  const routes = cases.map(({ start, goal, expected }) => {
    const route = navigation.route(start, goal)
    assert.equal(route.status, expected)
    return route
  })
  for (let query = 0; query < 15_000; query++) {
    const { start, goal } = cases[query % cases.length]
    navigation.route(start, goal)
  }
  const samples = cases.map(({ start, goal }) => Array.from({ length: 7 }, () => {
    const started = performance.now()
    for (let query = 0; query < 5_000; query++) navigation.route(start, goal)
    return (performance.now() - started) / 5_000
  }))
  console.log(JSON.stringify({
    variant,
    initMs,
    importMs,
    samples,
    routes,
    factorySha256: sha256(factoryBytes),
    meshSha256: sha256(meshBytes),
    raw: factoryBytes.length,
    gzip: gzipSync(factoryBytes).length,
  }))
} finally {
  navigation.dispose()
}
