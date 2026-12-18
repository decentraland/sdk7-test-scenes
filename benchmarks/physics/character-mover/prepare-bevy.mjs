import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [labPath, wasmPath, outPath] = process.argv.slice(2)
if (!labPath || !wasmPath || !outPath) {
  throw new Error('Usage: node prepare-bevy.mjs <built Ground Navigation Lab> <Box3D wasm> <new preview directory>')
}
const lab = resolve(labPath)
const out = resolve(outPath)
const require = createRequire(resolve(lab, 'package.json'))
const { build } = createRequire(require.resolve('tsx/package.json'))('esbuild')
const probe = await build({
  absWorkingDir: dirname(fileURLToPath(import.meta.url)),
  entryPoints: ['bevy-probe.mts'], bundle: true, write: false, format: 'iife', globalName: '__box3dProbe',
  alias: { '@lab-movement': resolve(lab, 'src/recipes/authoritative-navigation/movement.ts') },
  define: { BOX3D_BASE64: JSON.stringify((await readFile(wasmPath)).toString('base64')) }
})

await mkdir(out)
for (const path of ['package.json', 'scene.json', 'main.crdt', 'models', 'bin']) {
  await cp(resolve(lab, path), resolve(out, path), { recursive: true, errorOnExist: true, force: false })
}
const scene = resolve(out, 'bin/index.js')
const source = await readFile(scene, 'utf8')
await writeFile(scene, `${source}\n;${probe.outputFiles[0].text}
const __labLifecycle = module.exports;
module.exports = { ...__labLifecycle, async onUpdate(...args) {
  await __labLifecycle.onUpdate(...args);
  __box3dProbe.tick();
}};
`)
console.log(out)
