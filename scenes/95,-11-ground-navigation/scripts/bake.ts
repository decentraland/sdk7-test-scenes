import { mkdir, writeFile } from 'node:fs/promises'
import { exportNavMesh, init } from 'recast-navigation'
import { getSurfaces } from '../src/arena'
import { bakeNavcatMesh, NAVIGATION_BAKE } from '../src/navigation'
import { bakeDetourMesh } from '../src/navmesh/bake-detour'
import { sweepLayout } from '../src/recipes/authoritative-navigation/route-sweep'
import blockout from '../tools/navmesh/blockout.json'
import { collectBlockoutSurfaces } from '../tools/navmesh/blockout-surfaces.mjs'
import { bakeRoom } from '../tools/navmesh/bake-procedural-room'
import { writeBridgeModels } from './bake-bridge-models'
import { writeGlbRound } from './bake-glb-round'

function detourBytes(doorOpen: boolean) {
  const mesh = bakeDetourMesh(getSurfaces(doorOpen))
  try {
    return Array.from(exportNavMesh(mesh))
  } finally {
    mesh.destroy()
  }
}

async function main() {
  const output = new URL('../src/generated/', import.meta.url)
  await mkdir(output, { recursive: true })
  const meshes = {
    open: bakeNavcatMesh(getSurfaces(true)),
    closed: bakeNavcatMesh(getSurfaces(false))
  }
  const source = "import type { NavMesh } from 'navcat'\n\n" +
    "const meshes: { open: NavMesh; closed: NavMesh } = " + JSON.stringify(meshes) +
    '\n\nexport default meshes\n'
  await writeFile(new URL('meshes.ts', output), source)
  const scenarios = { blockout, sweep: sweepLayout }
  const creatorMeshes = Object.fromEntries(Object.entries(scenarios).map(([name, layout]) => {
    const { surfaces, settings } = collectBlockoutSurfaces(layout)
    return [name, bakeNavcatMesh(surfaces, { ...NAVIGATION_BAKE, ...settings })]
  }))
  await writeFile(new URL('creator-scenario-meshes.ts', output), "import type { NavMesh } from 'navcat'\n\n" +
    'const meshes: Record<\'blockout\' | \'sweep\', NavMesh> = ' + JSON.stringify(creatorMeshes) + '\nexport default meshes\n')
  const rooms = { scout: bakeRoom('scout'), heavy: bakeRoom('heavy') }
  await writeFile(new URL('procedural-rooms.ts', output), "import type { PreparedRooms } from '../procedural/navigation'\n\n" +
    'const rooms: PreparedRooms = ' + JSON.stringify(rooms) + '\n\nexport default rooms\n')
  await init()
  const detour = { open: detourBytes(true), closed: detourBytes(false) }
  await writeFile(new URL('detour-meshes.ts', output), 'export default ' + JSON.stringify(detour) + '\n')
  await Promise.all([writeBridgeModels(), writeGlbRound()])
}

void main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
