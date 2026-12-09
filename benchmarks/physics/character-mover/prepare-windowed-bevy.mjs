import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [labInput, wasmInput, outputInput, backend, actorsInput, authInput, ...extra] = process.argv.slice(2)
const actors = Number(actorsInput)
if (!labInput || !wasmInput || !outputInput || !['lab', 'box3d'].includes(backend) ||
    !Number.isInteger(actors) || actors < 1 || actors > 256 || extra.length) {
  throw new Error('Usage: pnpm exec node prepare-windowed-bevy.mjs <built Lab checkout> <Box3D wasm> <new preview> <lab|box3d> <NPC count> [prepared SDK7 authoritative preview]')
}
const lab = resolve(labInput)
const output = resolve(outputInput)
const dependencyRoot = authInput ? resolve(authInput) : lab
const bench = dirname(fileURLToPath(import.meta.url))
const probe = join(output, 'src', 'box3d-windowed')
const camera = { position: { x: 7.5, y: 0, z: 1.4 }, cameraTarget: { x: 7.5, y: 1.2, z: 8.5 } }

await mkdir(output)
const sourceFiles = authInput
  ? ['src/recipes/authoritative-navigation/movement.ts', 'src/navmesh/types.ts', 'src/procedural/clearance.ts']
  : ['src', 'tools/navmesh/blockout.json', 'creator/detour/src/navmesh/detour-wasm.mjs']
for (const path of ['main.crdt', 'models', ...sourceFiles]) {
  const target = join(output, path)
  await mkdir(dirname(target), { recursive: true })
  await cp(join(lab, path), target, { recursive: true, errorOnExist: true, force: false })
}
for (const path of ['package.json', 'tsconfig.json']) {
  await cp(join(dependencyRoot, path), join(output, path))
}
await symlink(join(dependencyRoot, 'node_modules'), join(output, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
await mkdir(probe)
await mkdir(join(probe, 'navmesh'))
await cp(join(bench, 'bevy-windowed-scene.ts'), join(probe, 'index.ts'))
await cp(join(bench, 'mover-wasm.mjs'), join(probe, 'mover-wasm.mjs'))
await cp(join(lab, 'tools', 'navmesh', 'blockout.json'), join(probe, 'blockout.json'))
for (const path of ['runtime.mjs', 'runtime.d.mts', 'types.ts']) {
  await cp(join(lab, 'creator', 'navcat', 'src', 'navmesh', path), join(probe, 'navmesh', path))
}
const wasmBase64 = (await readFile(resolve(wasmInput))).toString('base64')
await writeFile(join(probe, 'wasm-bytes.ts'), `export const wasmBase64 = ${JSON.stringify(wasmBase64)}\n`)
await writeFile(join(probe, 'settings.json'), JSON.stringify({ backend, actors, authoritative: Boolean(authInput), camera }))
const scenePath = join(lab, 'scene.json')
const scene = JSON.parse(await readFile(scenePath, 'utf8'))
scene.spawnPoints = [{ name: 'Benchmark camera', default: true, ...camera }]
if (authInput) scene.authoritativeMultiplayer = true
await writeFile(join(output, 'scene.json'), JSON.stringify(scene, null, 2) + '\n')

const originalMain = join(output, 'src', 'index.ts')
const mountImport = "import { mountWindowedProbe } from './box3d-windowed'\n"
const source = authInput ? 'export async function main() {\n  await mountWindowedProbe()\n}\n'
  : (await readFile(originalMain, 'utf8')).replace('export function main() {',
    'export async function main() {\n  await mountWindowedProbe()')
if (!source.includes('await mountWindowedProbe()')) throw new Error('Could not locate Ground Navigation Lab main()')
await writeFile(originalMain, mountImport + source)

const surfaceTools = join(lab, 'creator', 'navcat', 'tools')
const node = (script, args, cwd) => execFileSync(process.execPath, [script, ...args], { cwd, windowsHide: true, stdio: 'inherit' })
const surfaces = join(probe, 'surfaces.json')
node(join(surfaceTools, 'blockout-surfaces.mjs'), ['tools/navmesh/blockout.json', surfaces], lab)
node(join(surfaceTools, 'bake.mjs'), [surfaces, join(probe, 'mesh.ts')], lab)
node(join(dependencyRoot, 'node_modules', '@dcl', 'sdk-commands', 'dist', 'index.js'),
  ['build', '--skip-install', '--production', '--dir', output], output)

const bundle = join(output, scene.main)
const generated = await readFile(bundle, 'utf8')
const transport = /([\w$]+)\(\{\s*crdtSendToRenderer:\s*([\w$.]+)\s*\}\)/g
if ([...generated.matchAll(transport)].length !== 1) {
  throw new Error('Expected exactly one SDK renderer transport seam. Refusing to report CRDT timing from an uninstrumented bundle.')
}
const instrumented = generated.replace(transport, (_, transportFactory, send) => `${transportFactory}({ async crdtSendToRenderer(batch) {
  const started = performance.now();
  try { return await ${send}(batch); }
  finally { globalThis.__box3dObserveCrdt?.(performance.now() - started, batch.data?.byteLength ?? 0); }
} })`)
await writeFile(bundle, instrumented)

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
async function fileHashes(relativePath) {
  const entries = await readdir(join(lab, relativePath), { recursive: true, withFileTypes: true })
  return Promise.all(entries.filter(entry => entry.isFile()).map(async entry => {
    const path = resolve(entry.parentPath, entry.name)
    return [path.slice(lab.length + 1).replaceAll('\\', '/'), hash(await readFile(path))]
  }))
}
const originalFiles = (await Promise.all(['src', 'models'].map(fileHashes))).flat()
for (const path of ['main.crdt', 'scene.json', 'bin/index.js', 'package.json', 'tools/navmesh/blockout.json']) {
  originalFiles.push([path, hash(await readFile(join(lab, path)))])
}
originalFiles.sort(([a], [b]) => a.localeCompare(b))
const metadata = {
  labRevision: execFileSync('git', ['-C', lab, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  labInputsSha256: hash(JSON.stringify(originalFiles)),
  labBundleSha256: originalFiles.find(([path]) => path === 'bin/index.js')[1],
  bundleSha256: hash(instrumented),
  wasmSha256: hash(Buffer.from(wasmBase64, 'base64')),
  entry: scene.main,
  backend, actors, authoritative: Boolean(authInput)
}
await writeFile(join(output, 'box3d-windowed-manifest.json'), JSON.stringify(metadata, null, 2) + '\n')
console.log(`Prepared ${backend} with ${actors} NPCs in ${output}`)
