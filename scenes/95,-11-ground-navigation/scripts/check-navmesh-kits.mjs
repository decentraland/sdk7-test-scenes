import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const root = await mkdtemp(join(tmpdir(), 'sdk7-navmesh-kits-'))
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
console.log('Consumer fixtures: ' + root)

async function run(cwd, ...args) {
  await new Promise((done, reject) => {
    const child = spawn(process.execPath, args, { cwd, stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code) => code === 0 ? done() : reject(new Error(args[0] + ' failed: ' + code)))
  })
}

async function copyKit(backend, dir) {
  await cp(resolve('creator', backend), dir, { recursive: true })
  const manifest = JSON.parse(await readFile(join(dir, 'SOURCE.json'), 'utf8'))
  for (const [file, expected] of Object.entries(manifest.files)) {
    const bytes = await readFile(join(dir, file))
    const contents = expected.text ? Buffer.from(bytes.toString('utf8').replaceAll('\r\n', '\n')) : bytes
    if (contents.length !== expected.bytes || sha256(contents) !== expected.sha256) throw new Error(file + ' checksum mismatch.')
  }
}

const glbModel = 'models/navmesh-example/two-floors.glb'
const primitive = process.argv.includes('--primitive')
const starter = primitive ? 'startNavigationExample' : 'startGlbNavigationExample'
const entry = primitive ? 'starter' : 'glb-starter'
for (const backend of ['navcat', 'detour']) {
  const scene = join(root, backend)
  const offline = join(scene, 'tools')
  await copyKit(backend, scene)
  await run(offline, 'bake.mjs', 'surfaces.json', 'baked.ts')
  await run(offline, 'glb-surfaces.mjs', join(scene, glbModel), 'glb-surfaces.json')
  const { surfaces } = JSON.parse(await readFile(join(offline, 'glb-surfaces.json'), 'utf8'))
  assert.equal(surfaces.length, 4, 'Extract only the four physics surfaces.')
  assert.deepEqual(surfaces.map(({ vertices }) => [0, 1, 2].map((axis) => {
    const values = vertices.map((vertex) => vertex[axis])
    return [Math.round(Math.min(...values)), Math.round(Math.max(...values))]
  })), [
    [[2, 14], [0, 0], [2, 14]], [[2, 5], [0, 3], [3, 9]],
    [[2, 14], [3, 3], [9, 13]], [[6, 9], [3, 3], [2, 4]],
  ], 'Preserve the nested, mirrored and matrix-transformed SDK positions.')
  assert.ok(surfaces.every(({ vertices, triangles }) => {
    const [a, b, c] = triangles.map((index) => vertices[index])
    return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0
  }), 'All collider tops face up in SDK coordinates.')
  await run(offline, 'glb-surfaces.mjs', join(scene, glbModel), 'decorative.json', 'decorative-bridge_visual')
  const decorative = JSON.parse(await readFile(join(offline, 'decorative.json'), 'utf8')).surfaces
  assert.equal(decorative.length, 1, 'Explicit selection replaces the suffix rule.')
  await writeFile(join(offline, 'all-surfaces.json'), JSON.stringify({ surfaces: [...surfaces, ...decorative] }))
  await run(offline, 'bake.mjs', 'glb-surfaces.json', 'glb-baked.ts')
  await run(offline, 'bake.mjs', 'all-surfaces.json', 'all-baked.ts')
  const sourceMesh = join(scene, 'src/navmesh/examples/mesh.ts')
  await writeFile(join(offline, 'verify.mjs'), String.raw`
import * as api from ${JSON.stringify(pathToFileURL(join(scene, 'src/navmesh/runtime.mjs')).href)}
const { openNavigation } = api
import mesh from './baked.ts'
import glbMesh from './glb-baked.ts'
import allMesh from './all-baked.ts'
import { readFile } from 'node:fs/promises'
const starter = (await readFile(${JSON.stringify(sourceMesh)}, 'utf8')).replaceAll('\r\n', '\n')
if (JSON.stringify(mesh) !== starter.slice('export default '.length, -' as const\n'.length)) {
  throw new Error('Baker does not reproduce the starter mesh.')
}
const wrongBackend = mesh.backend === 'navcat' ? 'detour' : 'navcat'
await openNavigation({ ...mesh, backend: wrongBackend }).then(
  () => { throw new Error('The other backend mesh was accepted.') },
  (error) => { if (!String(error).includes('Expected')) throw error },
)
await openNavigation({ ...mesh, mesh: { nodes: [], tiles: {}, tileWidth: 1 } }).then(
  () => { throw new Error('An incomplete mesh was accepted.') },
  (error) => { if (!String(error).includes('Invalid')) throw error },
)
const nav = await openNavigation(mesh)
const upper = nav.route([12.4, 0, 2.6], [8, 3, 11.5])
const isolated = nav.route([8, 0, 7], [7.5, 3, 3])
if (upper.status !== 'complete' || Math.abs(upper.points.at(-1)[1] - 3) > .35 || isolated.status !== 'unreachable') {
  throw new Error('The copied runtime did not reproduce the example routes.')
}
const start = [8, 0, 7]
const outside = [8, 0, 14.4]
if (nav.route(start, outside).status !== 'unreachable') throw new Error('The default snap window changed.')
nav.dispose()
nav.dispose()
const wider = await openNavigation(mesh, { snapHorizontal: 1.25 })
try {
  const route = wider.route(start, outside)
  if (route.status !== 'complete' || outside[2] - route.points.at(-1)[2] <= .55 ||
      wider.route(start, [8, 1.5, 11]).status !== 'unreachable') {
    throw new Error('The copied runtime did not widen horizontal snapping while preserving the floor limit.')
  }
} finally {
  wider.dispose()
}
console.log(mesh.backend + ': copied runtime and bake pass')
const glbPath = ${JSON.stringify(join(scene, 'src/navmesh/examples/glb-mesh.ts'))}
const shipped = await readFile(glbPath, 'utf8')
const rebaked = await readFile(new URL('./glb-baked.ts', import.meta.url), 'utf8')
if (shipped.replaceAll('\r\n', '\n') !== rebaked) throw new Error('The shipped GLB mesh differs from the offline rebake.')
for (const [data, expected] of [[glbMesh, 'unreachable'], [allMesh, 'complete']]) {
  const navigation = await openNavigation(data)
  try {
    const upper = navigation.route([12.4, 0, 2.6], [8, 3, 11.5])
    const island = navigation.route([8, 0, 7], [7.5, 3, 3])
    if (upper.status !== 'complete' || Math.abs(upper.points.at(-1)[1] - 3) > .35 || island.status !== expected) {
      throw new Error('The GLB geometry did not reproduce the upper route and decorative bridge control.')
    }
  } finally {
    navigation.dispose()
  }
}
if (mesh.backend === 'detour') {
  const advanced = await api.getPatchedDetour(glbMesh)
  try {
    const start = [12.4, 0, 2.6]
    const goal = [8, 3, 11.5]
    const edges = advanced.wallSegmentsAt(start, { includePortals: true })
    if (!edges?.success || edges.truncated || !edges.segments.length || edges.segments.some(({ start, end }) => start[2] < 0 || end[2] < 0) ||
        !advanced.wallSegmentsAt(start, { includePortals: true, maxSegments: 1 })?.truncated) {
      throw new Error('Patched wall segments did not return SDK-local edges.')
    }
    const sliced = advanced.findSlicedCorridor(start, goal, { iterationsPerBatch: 1 })
    if (!sliced.complete || sliced.refs.length < 2 || sliced.batches < 2 ||
        advanced.findSlicedCorridor(start, goal, { maxIterations: 1 }).complete ||
        advanced.findSlicedCorridor([8, 0, 7], [7.5, 3, 3]).complete) {
      throw new Error('Patched sliced search did not enforce budgets or reject a disconnected goal.')
    }
    advanced.setFlags(0, 0)
    if (advanced.wallSegmentsAt(start) !== undefined) throw new Error('Patched query ignored its include filter.')
  } finally {
    advanced.dispose()
    advanced.dispose()
  }
}
`)
  await run(offline, 'verify.mjs')
  await run(offline, 'measure.mjs', join(scene, 'src/navmesh/runtime.mjs'), 'baked.ts', 'routes.json')
  await run(offline, 'measure.mjs', join(scene, 'src/navmesh/runtime.mjs'), 'glb-baked.ts', 'glb-routes.json')
  await run(offline, 'blockout-surfaces.mjs', 'blockout.json', 'blockout-surfaces.json')
  await run(offline, 'bake.mjs', 'blockout-surfaces.json', 'blockout-mesh.ts')
  await run(offline, 'measure.mjs', join(scene, 'src/navmesh/runtime.mjs'), 'blockout-mesh.ts', 'blockout-routes.json')
  const sceneJson = JSON.parse(await readFile('scene.json', 'utf8'))
  sceneJson.display = { title: 'Copied navmesh kit · ' + backend }
  sceneJson.spawnPoints = sceneJson.spawnPoints.slice(0, 1)
  await writeFile(join(scene, 'scene.json'), JSON.stringify(sceneJson))
  await writeFile(join(scene, 'package.json'), JSON.stringify({
    name: 'sdk7-navmesh-consumer-' + backend, private: true, type: 'module',
    scripts: { build: 'sdk-commands build --skip-install' },
    devDependencies: { '@dcl/sdk': '7.30.1', '@dcl/js-runtime': '7.30.1', '@dcl/sdk-commands': '7.30.1' },
  }))
  await writeFile(join(scene, 'tsconfig.json'), JSON.stringify({
    extends: '@dcl/sdk/types/tsconfig.ecs7.json',
    compilerOptions: { strict: true, skipLibCheck: true },
    include: ['src/**/*.ts'],
  }))
  await writeFile(join(scene, '.dclignore'), '.*\nnode_modules\nsrc\ntools\nlicenses\npackage.json\ntsconfig.json\n**/*.md\n')
  await writeFile(join(scene, 'src/index.ts'), `
import { engine, Transform } from '@dcl/sdk/ecs'
import { ${starter} } from './navmesh/examples/${entry}'

export function main() {
  // Existing game-owned entry point and entity.
  Transform.create(engine.addEntity(), { position: { x: 1, y: 0, z: 1 } })
  ${starter}()
}
`)
  const modules = join(scene, 'node_modules/@dcl')
  await mkdir(modules, { recursive: true })
  for (const dependency of ['sdk', 'js-runtime', 'sdk-commands']) {
    await symlink(resolve('node_modules/@dcl', dependency), join(modules, dependency), 'junction')
  }
  const packageRunner = process.env.npm_execpath
  if (packageRunner && /pnpm\.(?:cjs|mjs|js)$/i.test(packageRunner)) {
    await run(scene, packageRunner, 'run', 'build')
  } else {
    await run(scene, require.resolve('@dcl/sdk-commands/dist/index.js'), 'build', '--skip-install', '--dir', scene)
  }
  const bin = await readFile(join(scene, 'bin/index.js'))
  console.log(backend + ': clean SDK7 build ' + bin.length + ' bytes')
}
