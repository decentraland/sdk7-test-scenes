import { cp, mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { capsuleAsset } from './capsule-asset.mjs'

const [labInput, outInput, ...extra] = process.argv.slice(2)
if (!labInput || !outInput || extra.length) {
  throw new Error('Usage: pnpm exec node prepare-sdk-preview.mjs <Ground Navigation Lab> <new preview directory>')
}
const sources = dirname(fileURLToPath(import.meta.url))
const kernel = resolve(sources, '../../../../scenes/95,-11-ground-navigation/src/character-mover')
const lab = resolve(labInput)
const out = resolve(outInput)
const probe = join(out, 'src', 'mover')
await mkdir(out)
await mkdir(probe, { recursive: true })
for (const name of await readdir(sources)) {
  if (name.endsWith('.ts')) await cp(join(sources, name), join(probe, name))
}
for (const name of await readdir(kernel)) {
  if (name.endsWith('.ts')) await cp(join(kernel, name), join(probe, name))
}
for (const name of ['fixtures.json', 'results.windows-x64.json']) {
  await cp(join(sources, '..', name), join(out, 'src', name))
}
await cp(join(sources, 'round-fixtures.json'), join(probe, 'round-fixtures.json'))
const { cases } = JSON.parse(await readFile(join(sources, 'round-fixtures.json'), 'utf8'))
const models = join(out, 'models')
await mkdir(models)
for (const fixture of cases) {
  if (fixture.kind === 'capsule') {
    await writeFile(join(models, `${fixture.id}.gltf`), JSON.stringify(capsuleAsset(fixture)))
  }
}
await symlink(join(lab, 'node_modules'), join(out, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir')
const { scene, main, ecs7, runtimeVersion } = JSON.parse(await readFile(join(lab, 'scene.json'), 'utf8'))
await writeFile(join(out, 'scene.json'), JSON.stringify({
  scene,
  main,
  ecs7,
  runtimeVersion,
  spawnPoints: [{ name: 'Character mover probe', default: true,
    position: { x: 5, y: 1, z: 3 }, cameraTarget: { x: 8, y: 1, z: 8 } }],
  display: { title: 'Lean TypeScript character mover', description: 'Local SDK7 collision probe' }
}, null, 2))
await writeFile(join(out, 'package.json'), JSON.stringify({ name: 'lean-ts-mover-probe', private: true, type: 'module' }))
await writeFile(join(out, 'tsconfig.json'), JSON.stringify({
  extends: '@dcl/sdk/types/tsconfig.ecs7.json',
  compilerOptions: { strict: true, skipLibCheck: true, module: 'esnext', moduleResolution: 'bundler', resolveJsonModule: true },
  include: ['src/**/*.ts']
}))
await writeFile(join(out, '.dclignore'), '.*\nnode_modules\nsrc\npackage.json\ntsconfig.json\n')
await writeFile(join(out, 'src', 'index.ts'), "export { main } from './mover/sdk-probe.js'\n")
console.log(out)
