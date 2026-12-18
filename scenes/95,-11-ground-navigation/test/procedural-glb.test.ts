import { beforeAll, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { collectGlbSurfaces } from '../creator/navcat/tools/glb-surfaces.mjs'
import templates from '../src/generated/procedural-glb'
import { initializeDetour } from '../src/navmesh/detour-runtime'
import { checkGlbRound, createGlbRouteFollower } from '../src/procedural/glb-round-navigation'
import { generateGlbRound, GLB_ASSETS, GLB_SEEDS, glbModelPath, glbRoundSurfaces } from '../src/procedural/glb-round-layout'

beforeAll(initializeDetour)

it('ships the same local templates the scene can extract from its GLB models', async () => {
  for (const asset of GLB_ASSETS) {
    const file = await readFile(new URL('../' + glbModelPath(asset), import.meta.url))
    expect(collectGlbSurfaces(file, [asset]).surfaces).toEqual(templates[asset])
  }
})

it('matches an independently expanded ramp under translation, rotation and reflection', () => {
  // Seed 11 places the ramp at local X=2.95 and turns its SDK parent by 270 degrees.
  const round = generateGlbRound(11)
  const ramp = glbRoundSurfaces(round, 0, templates)[2]
  const expected = [[6.7, .4, 11.7], [3.5, 1.9, 11.7], [3.5, 1.9, 9.4], [6.7, .4, 9.4]]
  for (const [i, vertex] of ramp.vertices.entries()) {
    vertex.forEach((value, axis) => expect(value).toBeCloseTo(expected[i][axis], 5))
  }
  expect(ramp.triangles).toEqual([0, 2, 1, 0, 3, 2])
})

it('detects an ignored SDK placement or omitted ramp collision template', () => {
  const round = generateGlbRound(11)
  const modelLocal = { ...round, instances: round.instances.map((instance) => ({ ...instance, placement: {} })) }
  expect(checkGlbRound(modelLocal, 0, 'navcat', templates).passed).toBe(false)
  expect(checkGlbRound(round, 0, 'navcat', { ...templates, ramp: [] }).checks.ramp).toBe(false)
})

it.each((['navcat', 'detour'] as const).flatMap((backend) => GLB_SEEDS.map((seed) => ({ backend, seed }))))(
  '$backend uses the current GLB geometry for every edit in seed $seed', ({ backend, seed }) => {
    const round = generateGlbRound(seed)
    for (const phase of [0, 1, 2] as const) {
      const { checks, ground, upper } = checkGlbRound(round, phase, backend, templates)
      expect(checks, 'phase ' + phase).toEqual({ wall: true, ramp: true, deck: true, shelf: true })
      for (const [label, route] of [['ground', ground], ['upper', upper]] as const) {
        if (route.status !== 'complete') continue
        const follower = createGlbRouteFollower(round, phase, templates, route.points)
        const outcome = follower.advance(50)
        expect(outcome, label + ' phase ' + phase + ' · ' + follower.position().join(', ')).toBe('arrived')
      }
    }
  }
)
