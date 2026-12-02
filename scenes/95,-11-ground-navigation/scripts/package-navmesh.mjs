import { createHash } from 'node:crypto'
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { createRequire, isBuiltin } from 'node:module'
import { dirname, resolve } from 'node:path'
import { getSurfaces, SCENARIOS } from '../src/navmesh/examples/layout.ts'
import { glbLayout } from '../src/navmesh/examples/glb-layout.ts'
import { prepareMesh as prepareNavcat } from '../tools/navmesh/bake-navcat.ts'
import { prepareMesh as prepareDetour } from '../src/navmesh/bake-detour.ts'
import { makeExampleGlb } from '../tools/navmesh/example-glb.mjs'
import { collectGlbSurfaces } from '../tools/navmesh/glb-surfaces.mjs'

const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve('@dcl/sdk-commands/package.json'))('esbuild')
const { detourWasmSha256 } = require('../tools/catalog/benchmark-inputs.json')
const verify = process.argv.includes('--verify')
const output = resolve('creator')
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const text = async (path) => (await readFile(path, 'utf8')).replace(/\r\n/g, '\n')
const sceneUrl = 'https://github.com/decentraland/sdk7-test-scenes'
const scenePath = 'scenes/95,-11-ground-navigation'
const navcatRoot = await realpath('node_modules/navcat')
const backends = [
  {
    name: 'navcat',
    prepare: prepareNavcat,
    sources: [
      { name: 'navcat', version: '0.4.1', url: 'https://github.com/isaac-mason/navcat', license: 'MIT' },
      { name: 'mathcat', version: '0.0.12', url: 'https://github.com/isaac-mason/mathcat', license: 'MIT' },
    ],
    notices: {
      'navcat.txt': resolve(navcatRoot, 'LICENSE'),
      'mathcat.txt': resolve(dirname(navcatRoot), 'mathcat/LICENSE'),
    },
    otherEngine: /recast(-navigation|\.js)/,
  },
  {
    name: 'detour',
    prepare: prepareDetour,
    sources: [
      { name: 'recast-navigation-js', version: '0.44.0', url: 'https://github.com/isaac-mason/recast-navigation-js', license: 'MIT' },
      { name: 'Recast Navigation', revision: '599fd0f023181c0a484df2a18cf1d75a3553852e', url: 'https://github.com/isaac-mason/recastnavigation/tree/599fd0f023181c0a484df2a18cf1d75a3553852e', license: 'Zlib' },
      { name: 'FastLZ', url: 'https://github.com/isaac-mason/recastnavigation/blob/599fd0f023181c0a484df2a18cf1d75a3553852e/RecastDemo/Contrib/fastlz/fastlz.c', license: 'MIT' },
    ],
    notices: {
      'recast-navigation-js.txt': 'node_modules/recast-navigation/LICENSE',
      'RecastNavigation.txt': 'tools/navmesh/notices/RecastNavigation.txt',
      'FastLZ.txt': 'tools/navmesh/notices/FastLZ.txt',
    },
    otherEngine: /[/]navcat[/]/,
  },
]

async function bundle(contents, platform, backend) {
  const factoryImport = platform === 'browser' ? './detour-wasm.mjs' : '../src/navmesh/detour-wasm.mjs'
  const result = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'ts' },
    platform, format: 'esm', target: platform === 'node' ? 'es2022' : 'es2020',
    bundle: true, write: false, minify: true, metafile: true, legalComments: 'none',
    plugins: [{
      name: 'copy-kit-patched-detour',
      setup(plugin) {
        plugin.onResolve({ filter: /\/detour-wasm\.mjs$/ }, () => ({ path: factoryImport, external: true }))
      },
    }],
  })
  const [entry] = Object.values(result.metafile.outputs)
  const external = entry.imports.filter(({ path }) => path !== factoryImport && (platform === 'browser' || !isBuiltin(path)))
  if (external.length) throw new Error(backend.name + ' contains unexpected imports: ' + JSON.stringify(external))
  if (Object.entries(entry.inputs).some(([path, { bytesInOutput }]) => bytesInOutput > 0 &&
    (backend.otherEngine.test(path.replaceAll('\\', '/')) || path.includes('recast-navigation.wasm-compat.js'))
  )) throw new Error(backend.name + ' includes an unexpected engine or stock factory.')
  if (entry.imports.some(({ path }) => path === factoryImport) !== (backend.name === 'detour')) {
    throw new Error('Unexpected patched factory import in ' + backend.name + ' ' + platform + ' bundle.')
  }
  return result.outputFiles[0].text
}

async function publish(name, data) {
  const path = resolve(output, name)
  if (verify) {
    const matches = typeof data === 'string' ? data === await text(path) : data.equals(await readFile(path))
    if (!matches) throw new Error(name + ' is stale. Run pnpm navmesh:pack.')
  } else {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, data)
  }
}

const model = makeExampleGlb()
const glbSurfaces = collectGlbSurfaces(model).surfaces
const glbRoutes = [
  { id: 'upper-floor', start: glbLayout.start, goal: glbLayout.goal, expected: 'complete' },
  { id: 'isolated-platform', ...glbLayout.isolated, expected: 'unreachable' },
]
for (const backend of backends) {
  const { name } = backend
  const notices = { 'licenses/Ground Navigation Lab.txt': await text('LICENSE') }
  for (const [file, path] of Object.entries(backend.notices)) notices['licenses/' + file] = await text(path)
  const runtimeExports = name === 'detour' ? 'openNavigation, getPatchedDetour' : 'openNavigation'
  const runtime = await bundle('export { ' + runtimeExports + ' } from "./src/navmesh/' + name + '-runtime.ts"', 'browser', backend)
  const bakeSource = name === 'detour' ? 'src/navmesh/bake-detour.ts' : 'tools/navmesh/bake-navcat.ts'
  const baker = await bundle(
    'import { bakeCli } from "./tools/navmesh/bake-cli.ts"; import { prepareMesh } from "./' + bakeSource +
    '"; await bakeCli(prepareMesh);',
    'node', backend,
  )
  const starter = await backend.prepare(getSurfaces(true))
  const glbStarter = await backend.prepare(glbSurfaces)
  const files = {
    'README.md': await text('tools/navmesh/consumer-readme.md') + (name === 'detour' ? await text('tools/navmesh/patched-detour-readme.md') : ''),
    'src/navmesh/runtime.mjs': runtime,
    'src/navmesh/runtime.d.mts': "import type { OpenNavigation } from './types'\nexport declare const openNavigation: OpenNavigation\n" +
      (name === 'detour' ? await text('tools/navmesh/detour-bindings.d.mts') : ''),
    'src/navmesh/types.ts': await text('src/navmesh/types.ts'),
    'src/navmesh/examples/layout.ts': await text('src/navmesh/examples/layout.ts'),
    'src/navmesh/examples/two-floors.ts': await text('src/navmesh/examples/two-floors.ts'),
    'src/navmesh/examples/mesh.ts': 'export default ' + JSON.stringify(starter) + ' as const\n',
    'src/navmesh/examples/starter.ts': "import { openNavigation } from '../runtime.mjs'\nimport mesh from './mesh'\nimport { mountTwoFloorExample } from './two-floors'\n\nexport function startNavigationExample() {\n  return mountTwoFloorExample(openNavigation, mesh)\n}\n",
    [glbLayout.model]: model,
    'src/navmesh/examples/glb-layout.ts': await text('src/navmesh/examples/glb-layout.ts'),
    'src/navmesh/examples/glb-mesh.ts': 'export default ' + JSON.stringify(glbStarter) + ' as const\n',
    'src/navmesh/examples/glb-starter.ts': "import { openNavigation } from '../runtime.mjs'\nimport mesh from './glb-mesh'\nimport { glbLayout } from './glb-layout'\nimport { mountTwoFloorExample } from './two-floors'\n\nexport function startGlbNavigationExample() {\n  return mountTwoFloorExample(openNavigation, mesh, undefined, 64, glbLayout)\n}\n",
    'tools/README.md': await text('tools/navmesh/bake-readme.md'),
    'tools/bake.mjs': baker,
    'tools/glb-surfaces.mjs': await text('tools/navmesh/glb-surfaces.mjs'),
    'tools/blockout-surfaces.mjs': await text('tools/navmesh/blockout-surfaces.mjs'),
    'tools/blockout.json': await text('tools/navmesh/blockout.json'),
    'tools/blockout-routes.json': await text('tools/navmesh/blockout-routes.json'),
    'tools/measure.mjs': await text('tools/navmesh/measure.mjs'),
    'tools/glb-routes.json': JSON.stringify(glbRoutes, null, 2) + '\n',
    'tools/surfaces.json': JSON.stringify({ surfaces: getSurfaces(true) }, null, 2) + '\n',
    'tools/routes.json': JSON.stringify(SCENARIOS.filter(({ doorOpen }) => doorOpen).map(({ id, start, goal, expected }) =>
      ({ id, start, goal, expected })), null, 2) + '\n',
    ...notices,
  }
  if (name === 'detour') {
    const factory = 'src/navmesh/detour-wasm.mjs'
    files[factory] = await readFile(resolve(output, name, factory))
    if (sha256(files[factory]) !== detourWasmSha256) throw new Error('Patched Detour factory is stale.')
  }
  const manifest = {
    version: 2, backend: name,
    source: sceneUrl + '/tree/main/' + scenePath,
    ...(name === 'detour' && { detourWasmSha256, patch: sceneUrl + '/blob/main/' + scenePath + '/tools/catalog/patched-detour.patch' }),
    sources: backend.sources,
    files: Object.fromEntries(Object.entries(files).map(([file, data]) =>
      [file, { bytes: Buffer.byteLength(data), sha256: sha256(data), ...(typeof data === 'string' && { text: true }) }])),
  }
  files['SOURCE.json'] = JSON.stringify(manifest, null, 2) + '\n'
  for (const [file, data] of Object.entries(files)) {
    if (file !== 'src/navmesh/detour-wasm.mjs') await publish(name + '/' + file, data)
  }
  console.log(name + ': ' + Object.keys(files).length + ' files')
}
