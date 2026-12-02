import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { buildingModelSurfaces, GLB_ASSETS, glbModelPath } from '../src/procedural/glb-round-layout'
import { collectGlbSurfaces } from '../creator/navcat/tools/glb-surfaces.mjs'
import { encodeSurfaceModel } from './bake-bridge-models'

const colors = {
  ground: [.23, .29, .38, 1], wall: [.62, .29, .31, 1], ramp: [.25, .62, .63, 1],
  deck: [.29, .43, .64, 1], shelf: [.45, .35, .63, 1]
}

export async function writeGlbRound() {
  await mkdir(new URL('../models/procedural-glb/', import.meta.url), { recursive: true })
  const entries = await Promise.all(GLB_ASSETS.map(async (asset) => {
    const url = new URL('../' + glbModelPath(asset), import.meta.url)
    const model = encodeSurfaceModel(buildingModelSurfaces(asset), {
      generator: 'SDK7 procedural GLB fixture', name: asset, color: colors[asset]
    })
    await writeFile(url, model)
    const { surfaces } = collectGlbSurfaces(await readFile(url), [asset])
    return [asset, surfaces] as const
  }))
  const source = "import type { GlbTemplates } from '../procedural/glb-round-layout'\n\n" +
    'const templates: GlbTemplates = ' + JSON.stringify(Object.fromEntries(entries)) + '\nexport default templates\n'
  await writeFile(new URL('../src/generated/procedural-glb.ts', import.meta.url), source)
}
