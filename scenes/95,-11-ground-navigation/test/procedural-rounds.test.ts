import { describe, expect, test } from 'vitest'
import { AGENT_RADII, generateRound, ROUND_SEEDS, type Profile } from '../src/procedural/layout'
import { openRound, ROUND_MODES, type Mode } from '../src/procedural/navigation'
import { createRoomGrid, distance, type ProceduralRoute } from '../src/procedural/routes'
import { followRoundRoute, roundGateBox } from '../src/procedural/round-movement'
import { bakeRoom } from '../tools/navmesh/bake-procedural-room'

const seeds = ROUND_SEEDS.map((_, seed) => seed)
const modes = ROUND_MODES.map(({ id }) => id)
const profiles = Object.keys(AGENT_RADII) as Profile[]
const inputs = seeds.flatMap((seed) => modes.flatMap((mode) => profiles.map((profile) => ({ seed, mode, profile }))))
const rooms = { scout: bakeRoom('scout'), heavy: bakeRoom('heavy') }

function updateUntilReady(nav: Awaited<ReturnType<typeof openRound>>) {
  for (let i = 1; i <= 60; i++) {
    if (nav.update()) return i
  }
  throw new Error('Gate never settled')
}

function expectCompleted(round: ReturnType<typeof generateRound>, profile: Profile, from: Parameters<typeof followRoundRoute>[2],
  route: ProceduralRoute) {
  const follower = followRoundRoute(round, profile, from, route, false)
  for (let frame = 0; frame < 1800 && !follower.complete; frame++) follower.step(1 / 60)
  expect(follower.complete).toBe(true)
}

function expectWalkingSupport(round: ReturnType<typeof generateRound>, route: ProceduralRoute) {
  const supports = round.slabs.filter((slab) => !slab.gate)
  for (const leg of route.legs.filter(({ portal }) => portal === undefined || portal === 'stairs')) {
    for (let i = 1; i < leg.points.length; i++) {
      const [ax, ay, az] = leg.points[i - 1]
      const [bx, by, bz] = leg.points[i]
      const samples = Math.max(1, Math.ceil(distance(leg.points[i - 1], leg.points[i]) / .125))
      for (let sample = 0; sample <= samples; sample++) {
        const t = sample / samples
        const [x, y, z] = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t]
        const hasFloor = supports.some(({ x0, x1, y0, y1, z0, z1 }) => x >= x0 - .001 && x <= x1 + .001 &&
          z >= z0 - .001 && z <= z1 + .001 && Math.abs(y - y0 - (y1 - y0) * (z - z0) / (z1 - z0)) < .3)
        if (!hasFloor) throw new Error('Walking segment left its authored surface at ' + [x, y, z].join(', '))
      }
    }
  }
}

describe('Procedural floors', () => {
  test('repeats a seed and changes upper-floor connectivity and placement across a round', () => {
    expect(generateRound(0)).toEqual(generateRound(0))
    expect(generateRound(0).rooms).not.toEqual(generateRound(1).rooms)
    expect(generateRound(0).portals.map(({ id }) => id)).not.toEqual(generateRound(1).portals.map(({ id }) => id))
    expect(generateRound(0).start.point.filter((_, i) => i !== 1))
      .toEqual(generateRound(0).goal.point.filter((_, i) => i !== 1))
  })

  test.each(inputs)('seed $seed · $mode · $profile reroutes to the upper floor', async ({ seed, mode, profile }) => {
    const round = generateRound(seed)
    const nav = await openRound(round, profile, mode, rooms)
    try {
      const open = nav.plan()
      expect(open?.portals).toContain(round.gatePortal)
      expect(nav.plan(round.start, round.isolated)).toBeUndefined()
      const offMap = { deck: 0 as const, point: [15.8, 0, 15.8] as const }
      expect(nav.plan(offMap, offMap)).toBeUndefined()
      if (!open) throw new Error('No initial route')
      if (nav.physicalGate) expect(nav.physicalGate()).toBe(true)
      const beforeEdit = followRoundRoute(round, profile, round.start.point, open, false)
      beforeEdit.step(.13)
      expect(beforeEdit.position[1]).toBeLessThan(.35)
      nav.setGate(true)
      expect(nav.plan()).toBeUndefined()
      const changes = updateUntilReady(nav)
      if (mode === 'tilecache' || mode === 'retained') expect(changes).toBeGreaterThan(1)
      if (nav.physicalGate) expect(nav.physicalGate()).toBe(false)
      expect(nav.plan({ deck: 2, point: [6.5, 6, 6] }, { deck: 2, point: [9.5, 6, 6] })?.portals).toEqual([])
      const reroute = nav.plan({ deck: 0, point: beforeEdit.position })
      expect(reroute?.revision).toBeGreaterThan(open.revision)
      expect(reroute?.portals).not.toContain(round.gatePortal)
      if (!reroute) throw new Error('No revised route')
      expectWalkingSupport(round, reroute)
      const follower = followRoundRoute(round, profile, beforeEdit.position, reroute, false, roundGateBox(round))
      for (let frame = 0; frame < 1800 && !follower.complete; frame++) follower.step(1 / 60)
      expect(follower.complete).toBe(true)
      expect(distance(follower.position, round.goal.point)).toBeLessThan(.35)
      const stale = followRoundRoute(round, profile, round.start.point, open, false, roundGateBox(round))
      expect(() => stale.step(20)).toThrow('Box3D blocked stairs')
      nav.setGate(false)
      updateUntilReady(nav)
      expect(nav.plan()?.portals).toContain(round.gatePortal)
      if (nav.physicalGate) expect(nav.physicalGate()).toBe(true)
    } finally {
      nav.dispose()
    }
  }, 30_000)

  test.each(modes)('special connectors preserve permissions and direction with %s', async (mode: Mode) => {
    const room = generateRound(1)
    const ladder = room.portals.find(({ kind }) => kind === 'ladder')!
    for (const profile of ['scout', 'heavy'] as const) {
      const nav = await openRound(room, profile, mode, rooms)
      try {
        const path = nav.plan(ladder.from, ladder.to)
        expect(path).toBeDefined()
        expect(path!.portals.includes(ladder.id)).toBe(profile === 'scout')
        expectCompleted(room, profile, ladder.from.point, path!)
      } finally {
        nav.dispose()
      }
    }
    const dropRound = generateRound(3)
    const drop = dropRound.portals.find(({ kind }) => kind === 'drop')!
    const nav = await openRound(dropRound, 'scout', mode, rooms)
    try {
      const route = nav.plan(drop.from, drop.to)
      expect(route?.portals).toContain(drop.id)
      expectCompleted(dropRound, 'scout', drop.from.point, route!)
      expect(nav.plan(drop.to, drop.from)?.portals).not.toContain(drop.id)
    } finally {
      nav.dispose()
    }
    const liftRound = generateRound(2)
    const lift = liftRound.portals.find(({ kind }) => kind === 'lift')!
    const elevatorNav = await openRound(liftRound, 'scout', mode, rooms)
    try {
      const route = elevatorNav.plan(lift.from, lift.to)
      expect(route?.portals).toContain(lift.id)
      expect(route?.legs.find((leg) => leg.portalId === lift.id)?.wait).toBeGreaterThan(0)
      expectCompleted(liftRound, 'scout', lift.from.point, route!)
    } finally {
      elevatorNav.dispose()
    }
  })

  test.each(seeds)('retained columns remove and restore support on seed %i', async (seed) => {
    const round = generateRound(seed)
    const nav = await openRound(round, 'heavy', 'retained', rooms)
    try {
      const first = nav.plan()
      expect(first?.portals).toContain(round.gatePortal)
      nav.setGate(true, 'gap')
      expect(nav.update()).toBe(false)
      expect(nav.physicalGate?.()).toBe(true)
      expect(nav.plan()).toBeUndefined()
      nav.setGate(false, 'gap')
      updateUntilReady(nav)
      expect(nav.plan()?.revision).toBe(2)
      expect(nav.plan()?.portals).toContain(round.gatePortal)
      nav.setGate(true, 'gap')
      updateUntilReady(nav)
      expect(nav.physicalGate?.()).toBe(false)
      const detour = nav.plan()
      expect(detour?.revision).toBe(3)
      expect(detour?.portals).not.toContain(round.gatePortal)
      if (!detour) throw new Error('No safe route after removing support.')
      expectWalkingSupport(round, detour)
      expect(nav.plan({ deck: 2, point: [6.5, 6, 6] }, { deck: 2, point: [9.5, 6, 6] })?.portals).toEqual([])
      expect(nav.counts.retainedColumns).toBe(nav.counts.appliedColumns)
      expect(nav.counts.appliedColumns).toBeLessThan(nav.counts.totalTiles)
      nav.setGate(false, 'gap')
      updateUntilReady(nav)
      expect(nav.physicalGate?.()).toBe(true)
      expect(nav.plan()?.portals).toContain(round.gatePortal)
    } finally {
      nav.dispose()
    }
  })

  test('cell graph goes around a notch with cardinal edges and keeps the local floor', () => {
    const grid = createRoomGrid('heavy')
    const route = grid.route([3.15, 0, -1], [3.15, 0, 2])
    expect(route.status).toBe('complete')
    expect(route.points.some(([x]) => x < 1.5)).toBe(true)
    const centers = route.points.slice(1, -1)
    expect(centers.slice(1).every((p, index) => p[0] === centers[index][0] || p[2] === centers[index][2])).toBe(true)
    expect(grid.route([0, 0, 0], [0, 3, 0]).status).toBe('unreachable')
  })
})
