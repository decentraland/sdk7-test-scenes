import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'

const blockout = JSON.parse(await readFile('tools/navmesh/blockout.json', 'utf8'))
const routes = JSON.parse(await readFile('tools/navmesh/blockout-routes.json', 'utf8'))
const door = routes.find(({ id }) => id === 'cross-door-and-low-rail')
if (!door) throw new Error('The blockout route list must include the doorway control.')
const controls = [
  { id: 'fine-cells', blockout, routes },
  {
    id: 'coarse-cells', blockout: { ...blockout, settings: { ...blockout.settings, cellSize: .2 } },
    routes: [{ ...door, id: 'coarse-cells-close-door', expected: 'unreachable' }]
  },
  {
    id: 'solid-rail', blockout: { ...blockout, ignoreBelow: .15 },
    routes: [{ ...door, id: 'solid-rail-cuts-floor', expected: 'unreachable' }]
  }
]

const digest = async file => createHash('sha256').update(await readFile(file)).digest('hex')
const run = (file, ...args) => execFileSync(process.execPath, [file, ...args], { encoding: 'utf8', windowsHide: true })
const git = (...args) => execFileSync('git', ['-C', process.cwd(), ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true
}).trim()
let source = null
try {
  git('ls-files', '--error-unmatch', 'scripts/compare-blockout.mjs')
  source = { commit: git('rev-parse', 'HEAD'), sceneDirty: git('status', '--porcelain', '--', '.') !== '' }
} catch {
  // An exported scene folder also contains the tools and measured inputs.
}

const work = await mkdtemp(join(tmpdir(), 'sdk7-blockout-'))
const engines = []
try {
  for (const backend of ['navcat', 'detour']) {
    const kit = resolve('creator', backend)
    const tool = file => join(kit, 'tools', file)
    const runtime = join(kit, 'src/navmesh/runtime.mjs')
    const manifest = JSON.parse(await readFile(join(kit, 'SOURCE.json'), 'utf8'))
    const measurements = []
    for (const control of controls) {
      const input = join(work, 'blockout.json')
      const list = join(work, 'routes.json')
      const surfaces = join(work, 'surfaces.json')
      const mesh = join(work, 'mesh.ts')
      await writeFile(input, JSON.stringify(control.blockout))
      await writeFile(list, JSON.stringify(control.routes))
      run(tool('blockout-surfaces.mjs'), input, surfaces)
      const bakeMs = []
      for (let trial = 0; trial < 5; trial++) {
        const start = performance.now()
        run(tool('bake.mjs'), surfaces, mesh)
        bakeMs.push(performance.now() - start)
      }
      const { openMs, results } = JSON.parse(run(tool('measure.mjs'), runtime, mesh, list))
      measurements.push({ configuration: control.id, bakeMs, openMs, results })
    }
    engines.push({ backend, modules: manifest.sources, runtimeSha256: await digest(runtime), measurements })
  }
} finally {
  await rm(work, { recursive: true, force: true })
}

const report = {
  capturedAt: new Date().toISOString(),
  source,
  environment: { node: process.version, platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model },
  inputs: controls,
  engines
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/blockout.json', JSON.stringify(report, null, 2) + '\n')
console.log('Wrote .comparison/blockout.json')
