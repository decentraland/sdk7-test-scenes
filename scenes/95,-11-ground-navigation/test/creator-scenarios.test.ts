import { beforeAll, expect, test } from 'vitest'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh, NAVIGATION_BAKE } from '../src/navigation'
import type { Navigator, Point } from '../src/navmesh/types'
import { canSweep } from '../src/recipes/authoritative-navigation/movement'
import { runRoleRecipe } from '../src/recipes/authoritative-navigation/roles'
import { angledBlocker, makeRoutePairs, runRouteSample, runRouteSweep, sweepLayout, sweepSeed } from '../src/recipes/authoritative-navigation/route-sweep'
import { runShelterRecipe } from '../src/recipes/authoritative-navigation/shelter'
import { collectBlockoutSurfaces } from '../tools/navmesh/blockout-surfaces.mjs'
import blockout from '../tools/navmesh/blockout.json'

function open(layout: Parameters<typeof collectBlockoutSurfaces>[0]) {
  const { surfaces, settings } = collectBlockoutSurfaces(layout)
  return createNavcatNavigatorFromMesh(bakeNavcatMesh(surfaces, { ...NAVIGATION_BAKE, ...settings }))
}

let blockoutNav: Navigator
let sweepNav: Navigator
beforeAll(() => {
  blockoutNav = open(blockout)
  sweepNav = open(sweepLayout)
})

test('reserves separate reachable shelters and rejects a ready route from before closure', () => {
  const run = runShelterRecipe(blockoutNav, blockout, () => 0)
  expect(run.nearest.map(({ slot, result }) => ({ slot, result }))).toEqual([
    { slot: 'west', result: 'blocked' }, { slot: 'beyond-gate', result: 'blocked' }
  ])
  expect(run.arrived.map(({ slot }) => slot)).toEqual(['rear', 'east'])
  const close = run.events.find(({ kind }) => kind === 'closed')
  expect(close).toMatchObject({ slot: 'west' })
  expect(run.events).toContainEqual({ kind: 'revoke', tick: close?.tick, actor: 0, slot: 'west' })
  expect(run.events).toContainEqual(expect.objectContaining({
    kind: 'stale', tick: close?.tick, actor: 1, rejectedComplete: true
  }))
  expect(run.events).toContainEqual(expect.objectContaining({ kind: 'wrong-floor', slot: 'upper' }))
  expect(run.events.filter(({ kind }) => kind === 'arrived').every(({ tick }) => tick > (close?.tick ?? Infinity))).toBe(true)
})

test('regional intent absorbs jitter and reacts to a region change and loss of a slot', () => {
  const continuous = runRoleRecipe(blockoutNav, blockout, 'continuous', () => 0)
  const region = runRoleRecipe(blockoutNav, blockout, 'region', () => 0)
  expect(region.replans).toBe(4)
  expect(continuous.replans).toBeGreaterThan(region.replans)
  expect(continuous.stale).toBeGreaterThan(0)
  expect(region.stale).toBe(0)
  expect(region.queries).toBeLessThan(continuous.queries)
  expect(region.events.filter(({ kind, tick }) => kind === 'assigned' && tick > 0 && tick < 16)).toEqual([])
  expect(region.events).toContainEqual(expect.objectContaining({ kind: 'route', tick: 17, member: 'alpha' }))
  expect(region.events).toContainEqual(expect.objectContaining({ kind: 'assigned', tick: 26, member: 'alpha', slot: 'right' }))
  expect(region.events).toContainEqual(expect.objectContaining({ kind: 'member-left', tick: 34, member: 'beta' }))
  expect(region.arrived).toEqual(continuous.arrived)
  for (const result of [region, continuous]) {
    const newest = new Map<string, number>()
    for (const { kind, member, version } of result.events) {
      if (kind === 'assigned') newest.set(member, version)
      if (kind === 'route' || kind === 'arrived') expect(version).toBe(newest.get(member))
    }
  }
})

test('uses the same seeded pairs and records actual arrival separately from complete routes', () => {
  expect(makeRoutePairs(sweepSeed, 96).slice(0, 5)).toEqual(makeRoutePairs(sweepSeed, 5))
  const run = runRouteSweep(sweepNav)
  expect(run.disconnected).toBe(24)
  const [direct, navmesh, repaired] = run.results
  expect(navmesh.arrived).toBeGreaterThan(direct.arrived)
  expect(repaired.arrived).toBeGreaterThan(navmesh.arrived)
  expect(repaired.arrived).toBe(run.count - run.disconnected)
  expect(navmesh.completeQueries).toBeGreaterThan(navmesh.arrived)
  for (const result of run.results) {
    expect(result.falseArrivals).toBe(0)
    expect(result.timeouts).toBe(0)
    expect(result.failures.filter(({ pair, result }) => pair.split && result === 'blocked')).toHaveLength(24)
  }
  expect(runRouteSample(sweepNav, 30, 'navmesh').result).toBe('blocked')
  expect(runRouteSample(sweepNav, 30, 'checked-direct').result).toBe('blocked')
  expect(runRouteSample(sweepNav, 30, 'queued-grid').result).toBe('arrived')
  expect(runRouteSample(sweepNav, 0, 'queued-grid').result).toBe('blocked')
})

test('repairs seeded pair 29 and reaches its original goal', () => {
  const run = runRouteSample(sweepNav, 29, 'queued-grid')
  expect(run.result).toBe('arrived')
  expect(run.positions[run.positions.length - 1]).toEqual(run.pair.goal)
})

test('checks the actual rotated rectangle rather than the unrotated or enclosing box', () => {
  const point: Point = [8.45, 0, 7.03]
  expect(canSweep(sweepLayout, [{ ...angledBlocker, yaw: 0 }], point, point)).toBe(true)
  expect(canSweep(sweepLayout, [angledBlocker], point, point)).toBe(false)
  const corner: Point = [8.25, 0, 4.1]
  expect(canSweep(sweepLayout, [angledBlocker], corner, corner)).toBe(true)
})
