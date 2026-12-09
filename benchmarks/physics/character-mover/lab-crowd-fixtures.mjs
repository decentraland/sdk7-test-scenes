import assert from 'node:assert/strict'

const castBudget = 5
const residualLimit = 0.006

// M05 dense antipodal circle and precision, Ground Navigation Lab tools/catalog/time-crowd.ts.
function antipodal({ count, rate, ring, rotation, skew, peerContacts = true }) {
  const radius = 0.3
  const starts = []
  const inward = []
  const step = 2 / rate
  for (let actor = 0; actor < count; actor++) {
    const angle = rotation + actor * Math.PI * 2 / count
    const x = ring * Math.cos(angle)
    const z = ring * Math.sin(angle)
    const offset = skew ? (actor % 2 ? -0.02 : 0.02) : 0
    starts.push([12 + x + offset, 0, 12 + z])
    const direction = [-2 * x - offset, 0, -2 * z]
    const scale = step / Math.hypot(...direction)
    inward.push(direction.map(value => value * scale))
  }
  const outward = inward.map(direction => direction.map(value => -value))
  const approachTicks = Math.round((ring / 2 + 0.5) * rate)
  const commands = Array.from({ length: approachTicks + rate }, (_, tick) => ({
    edits: [], rebuild: false, desired: tick < approachTicks ? inward : outward
  }))

  return {
    id: `m05-antipodal-${count}-${rate}-${skew ? 'skew' : 'symmetric'}${peerContacts ? '' : '-without-peers'}`,
    budget: castBudget, body: { radius, height: 1.6 },
    boxes: [[0, -1, 0, 24, 0, 24, 0]], starts, commands,
    crowd: {
      peerContacts, stepHz: rate, releases: starts.map(() => 0), ringM: ring, rotationRad: rotation, skew,
      // The unguarded reference can exceed the 6 mm gameplay target under simultaneous demands.
      rawOverlapCeilingM: peerContacts ? (count === 8 ? 0.01 : 0.03) : residualLimit
    }
  }
}

// M06 crossing flows and gate event, Ground Navigation Lab tools/catalog/time-crowd-gate.ts.
const crossingFloor = [
  [0, -1, 9, 8, 0, 11, 0], [12, -1, 9, 20, 0, 11, 0],
  [9, -1, 0, 11, 0, 8, 0], [9, -1, 12, 11, 0, 20, 0], [8, -1, 8, 12, 0, 12, 0]
]
const gate = [
  [8, -0.3, 8, 9.6, 2, 9.6, 0], [10.4, -0.3, 8, 12, 2, 9.6, 0],
  [8, -0.3, 10.4, 9.6, 2, 12, 0], [10.4, -0.3, 10.4, 12, 2, 12, 0]
]
const closeTick = 43
const openTick = 343
const parkedOffset = 30

function rotatePoint(x, z, arm) {
  return [[x, 0, z], [20 - x, 0, 20 - z], [z, 0, x], [20 - z, 0, 20 - x]][arm]
}

function crossing(delay) {
  const starts = []
  const releases = []
  const staging = []
  for (let arm = 0; arm < 4; arm++) {
    for (let actor = 0; actor < 8; actor++) {
      const x = 5 - Math.floor(actor / 2) * 1.2
      const z = 9.65 + actor % 2 * 0.7
      starts.push(rotatePoint(x, z, arm))
      releases.push(actor * 6)
      staging.push(x)
    }
  }
  const boxes = [...crossingFloor, ...gate.map(([x0, y0, z0, x1, y1, z1]) =>
    [x0 + parkedOffset, y0, z0, x1 + parkedOffset, y1, z1, 0])]
  const editsAt = offset => gate.map(([x0, y0, z0, x1, y1, z1], i) =>
    [crossingFloor.length + i, (x0 + x1) / 2 + offset, (y0 + y1) / 2, (z0 + z1) / 2, 0])
  const dirs = amount => [[amount, 0, 0], [-amount, 0, 0], [0, 0, amount], [0, 0, -amount]]
  const pace = 2 / 30
  const commands = Array.from({ length: openTick + 60 }, (_, tick) => {
    const edits = tick === closeTick + delay ? editsAt(0) : tick === openTick ? editsAt(parkedOffset) : []
    const desired = starts.map((_, actor) => {
      const arm = Math.floor(actor / 8)
      if (tick >= releases[actor] && tick < closeTick) {
        // Keep the first wave outside the insert before committing the change.
        const amount = Math.min(pace, 7.74 - staging[actor])
        staging[actor] += amount
        return dirs(amount)[arm]
      }
      // These are predeclared stale intents; no navmesh or collision-aware steering edits them.
      const moving = (tick >= closeTick && tick < closeTick + 70) || tick >= openTick
      return dirs(moving ? pace : 0)[arm]
    })
    return { edits, rebuild: false, desired }
  })
  return {
    id: delay ? 'm06-crossing-delayed-gate' : 'm06-crossing-same-tick-gate',
    budget: castBudget, body: { radius: 0.25, height: 1.2 }, boxes, starts, commands,
    crowd: {
      peerContacts: true, stepHz: 30, releases, rawOverlapCeilingM: 0.02,
      gate: { closeTick, actualCloseTick: closeTick + delay, openTick }
    }
  }
}

// M01 passing bay and opposing swap. Turn Lab's joint-state pocket into physical walls.
function passingBay(pocketAvailable) {
  const starts = [[2.7, 0, 0], [4.5, 0, 0]]
  const releases = [0, 0]
  const wall = (x0, x1, z0, z1) => [x0, 0, z0, x1, 2, z1, 0]
  const boxes = [[0, -1, -0.55, 6, 0, 1.65, 0], wall(0, 6, -0.55, -0.45)]
  if (pocketAvailable) {
    boxes.push(wall(0, 2.1, 0.45, 0.55), wall(3.3, 6, 0.45, 0.55),
      wall(2, 2.1, 0.55, 1.55), wall(3.3, 3.4, 0.55, 1.55), wall(2, 3.4, 1.55, 1.65))
  } else {
    boxes.push(wall(0, 6, 0.45, 0.55))
  }
  const yieldTick = 21
  const passTick = yieldTick + 54
  const returnTick = passTick + 21
  const stop = [0, 0, 0]
  const commands = Array.from({ length: returnTick + 40 }, (_, tick) => {
    const desired = tick < yieldTick ? [[0, 0, 0.05], stop] : tick < passTick ? [stop, [-0.05, 0, 0]]
      : tick < returnTick ? [[0, 0, -0.05], stop] : [[0.05, 0, 0], stop]
    return { edits: [], rebuild: false, desired }
  })
  return {
    id: `m01-passing-bay-${pocketAvailable ? 'open' : 'without-pocket'}`,
    budget: castBudget, body: { radius: 0.3, height: 1.6 }, boxes, starts, commands,
    crowd: { peerContacts: true, stepHz: 30, releases, rawOverlapCeilingM: residualLimit,
      bay: { pocketAvailable, yieldTick, passTick } }
  }
}

export const labCrowdFixtures = [
  antipodal({ count: 8, rate: 30, ring: 4, rotation: 0, skew: false }),
  antipodal({ count: 8, rate: 60, ring: 8, rotation: Math.PI / 6, skew: true }),
  antipodal({ count: 32, rate: 30, ring: 4, rotation: Math.PI / 6, skew: true }),
  antipodal({ count: 32, rate: 60, ring: 4, rotation: 0, skew: false }),
  antipodal({ count: 32, rate: 60, ring: 4, rotation: 0, skew: false, peerContacts: false }),
  crossing(0),
  crossing(1),
  passingBay(true),
  passingBay(false)
]

function gatePenetration([x, , z], radius) {
  return Math.max(0, ...gate.map(([x0, , z0, x1, , z1]) =>
    radius - Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0))))
}

export function crowdObservations(fixture, rows) {
  const { id, body: { radius }, crowd } = fixture
  const positions = fixture.starts.slice()
  let minCommittedGapM = Infinity
  let clippedFirstCasts = 0
  let peerGapTargetMisses = 0
  let residualTargetMisses = 0
  let gatePenetrationOnCloseM = 0
  let maxGatePenetrationAfterInsertM = 0
  let maxFormerGatePenetrationAfterOpenM = 0
  let gateTargetMisses = 0
  for (const [tick, { actors }] of rows.entries()) {
    for (const [actor, result] of actors.entries()) {
      if (crowd.releases[actor] > tick) {
        assert.ok(result.slice(0, 3).every((value, axis) => Math.abs(value - fixture.starts[actor][axis]) < 0.00001),
          `${id}: actor moved before release`)
        assert.deepEqual(result.slice(3), [1, 0, 0, 0, 0, 0], `${id}: actor cast before release`)
        continue
      }
      positions[actor] = result
      if (result[3] < 1) clippedFirstCasts++
      if (result[7] > residualLimit) residualTargetMisses++
      const [x, , z] = result
      let stepGap = Infinity
      for (let peer = 0; peer < positions.length; peer++) {
        if (peer === actor || crowd.releases[peer] > tick) continue
        const [px, , pz] = positions[peer]
        stepGap = Math.min(stepGap, Math.hypot(x - px, z - pz))
      }
      minCommittedGapM = Math.min(minCommittedGapM, stepGap)
      if (stepGap < 2 * radius - residualLimit) peerGapTargetMisses++
      if (crowd.gate && tick >= crowd.gate.closeTick) {
        const penetration = gatePenetration(result, radius)
        if (tick === crowd.gate.closeTick) gatePenetrationOnCloseM = Math.max(gatePenetrationOnCloseM, penetration)
        if (tick >= crowd.gate.openTick) {
          maxFormerGatePenetrationAfterOpenM = Math.max(maxFormerGatePenetrationAfterOpenM, penetration)
        } else if (tick >= crowd.gate.actualCloseTick) {
          maxGatePenetrationAfterInsertM = Math.max(maxGatePenetrationAfterInsertM, penetration)
          if (penetration > residualLimit) gateTargetMisses++
        }
      }
    }
  }
  if (crowd.peerContacts) {
    const minAllowedGap = 2 * radius - crowd.rawOverlapCeilingM
    assert.ok(minCommittedGapM >= minAllowedGap,
      `${id}: expected committed gap ≥ ${minAllowedGap} m, got ${minCommittedGapM}`)
    if (!crowd.bay?.pocketAvailable) assert.ok(clippedFirstCasts > 0, `${id}: test never clipped an intended cast`)
  } else {
    assert.ok(clippedFirstCasts === 0 && minCommittedGapM < 0.001,
      `${id}: opposing intents should cross without peer proxies`)
  }

  const observations = { minCommittedGapM, clippedFirstCasts, peerGapTargetMisses, residualTargetMisses }
  if (crowd.gate) {
    const delayed = crowd.gate.actualCloseTick > crowd.gate.closeTick
    const probeFractionOnClose = rows[crowd.gate.closeTick].actors[0][3]
    assert.ok(delayed ? gatePenetrationOnCloseM >= 0.02 : gatePenetrationOnCloseM <= residualLimit,
      `${id}: unexpected overlap in the gate footprint on closure tick: ${gatePenetrationOnCloseM}`)
    assert.ok(delayed ? probeFractionOnClose === 1 : probeFractionOnClose < 0.6, `${id}: closure probe did not react as expected`)
    assert.ok(maxGatePenetrationAfterInsertM <= crowd.rawOverlapCeilingM && maxFormerGatePenetrationAfterOpenM > 0.02,
      `${id}: unexpected overlap after the edits: ${maxGatePenetrationAfterInsertM} m closed, ${maxFormerGatePenetrationAfterOpenM} m open`)
    return { ...observations, gatePenetrationOnCloseM, maxGatePenetrationAfterInsertM, gateTargetMisses,
      maxFormerGatePenetrationAfterOpenM, probeFractionOnClose }
  }
  if (crowd.bay) {
    const { pocketAvailable, yieldTick, passTick } = crowd.bay
    const yieldZ = rows[yieldTick - 1].actors[0][2]
    const passX = rows[passTick - 1].actors[1][0]
    const finalX = rows.at(-1).actors.map(position => position[0])
    const swapped = finalX[0] > finalX[1]
    assert.ok(pocketAvailable ? yieldZ > 1 && passX < 2 && swapped : yieldZ < 0.2 && passX > 3 && !swapped,
      `${id}: incorrect physical passage, yield ${yieldZ}, pass ${passX}, final X ${finalX}`)
    return { ...observations, yieldZ, passX, finalX, swapped }
  }
  return observations
}
