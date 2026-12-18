import { cp, mkdir, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { bakeAuthoritativeFixture } from './authoritative-fixture'

const [destination = '.comparison/auth-nav', ...extra] = process.argv.slice(2)
if (!destination || extra.length) throw new Error('Usage: pnpm preview:prepare-authoritative [output-folder]')
await mkdir(destination, { recursive: true })
const contents = await readdir(destination)
if (contents.length) {
  const manifest = contents.includes('package.json') && JSON.parse(await readFile(join(destination, 'package.json'), 'utf8'))
  if (manifest?.name !== 'sdk7-authoritative-navigation-preview') {
    throw new Error('Choose an empty folder or a previously generated authoritative navigation preview.')
  }
}
await cp('tools/authoritative-navigation/preview', destination, { recursive: true })

for (const [from, to] of [
  ['src/recipes/authoritative-navigation', 'src/recipes/authoritative-navigation'],
  ['src/htn-planner', 'src/htn-planner'],
  ['src/procedural/clearance.ts', 'src/procedural/clearance.ts'],
  ...['geometry.ts', 'index.ts', 'mesh.ts', 'round.ts', 'spatial-index.ts'].map(name =>
    [`src/character-mover/${name}`, `src/character-mover/${name}`]),
  ['tools/navmesh/blockout.json', 'src/blockout.json'],
  ['creator/navcat/licenses', 'licenses'],
  ...['runtime.mjs', 'runtime.d.mts', 'types.ts'].map((name) =>
    [`creator/navcat/src/navmesh/${name}`, `src/navmesh/${name}`])
]) {
  const target = join(destination, to)
  await mkdir(join(target, '..'), { recursive: true })
  await cp(from, target, { recursive: true })
}
bakeAuthoritativeFixture(join(destination, 'src/mesh.ts'), join(destination, 'surfaces.json'))
console.log(`Prepared the SDK7 Multiplayer Server preview in ${destination}`)
