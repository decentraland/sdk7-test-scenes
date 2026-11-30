import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve('@dcl/sdk-commands/package.json'))('esbuild')
const inputs = require('../tools/catalog/benchmark-inputs.json')
const destination = resolve('src/navmesh/recast.js')
const factory = 'creator/detour/src/navmesh/detour-wasm.mjs'
const hash = createHash('sha256').update(await readFile(factory)).digest('hex')
if (hash !== inputs.detourWasmSha256) throw new Error(factory + ' does not match the catalogue pin.')

const copy = await build({
  absWorkingDir: process.cwd(),
  stdin: {
    contents: ['recast-navigation', 'recast-navigation/generators']
      .map((name) => 'export * from ' + JSON.stringify(require.resolve(name))).join('\n'),
    resolveDir: dirname(destination),
  },
  tsconfigRaw: {},
  mainFields: ['module', 'main'],
  bundle: true, platform: 'neutral', format: 'esm', target: 'es2020', write: false,
  minify: true, legalComments: 'none',
  metafile: true,
  plugins: [{
    name: 'local-detour-factory',
    setup(plugin) {
      plugin.onResolve({ filter: /^@recast-navigation\/wasm$/ }, () => ({
        path: '../../' + factory, external: true,
      }))
    }
  }],
})
const [output] = Object.values(copy.metafile.outputs)
if (output.imports.length !== 1 || output.imports[0].path !== '../../' + factory) {
  throw new Error('Expected exactly one external patched factory binding.')
}
const content = '// Generated from recast-navigation 0.44.0 by scripts/generate-detour-bindings.mjs.\n' +
  copy.outputFiles[0].text
if (process.argv.includes('--verify')) {
  if (content !== (await readFile(destination, 'utf8')).replaceAll('\r\n', '\n')) {
    throw new Error('Rebuild the local Recast JS bindings with pnpm navmesh:bindings.')
  }
} else await writeFile(destination, content)
