import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

export function bakeAuthoritativeFixture(output: string, surfaces: string) {
  const tool = (script: string, ...args: string[]) =>
    execFileSync(process.execPath, [resolve('creator/navcat/tools', script), ...args], { windowsHide: true })
  tool('blockout-surfaces.mjs', 'tools/navmesh/blockout.json', surfaces)
  tool('bake.mjs', surfaces, output)
}
