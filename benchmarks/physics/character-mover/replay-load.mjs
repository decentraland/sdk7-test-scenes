import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { parseArgs } from 'node:util'
import { crowdObservations, labCrowdFixtures } from './lab-crowd-fixtures.mjs'
import { openMoverWasm } from './mover-wasm.mjs'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { trace: { type: 'boolean' }, 'native-build': { type: 'string' }, 'wasm-build': { type: 'string' } }
})
const [native, wasmPath, out] = positionals
if (positionals.length !== 3) {
  throw new Error('Usage: pnpm exec node replay-load.mjs <native runner> <Box3D wasm> <new report.json> [--trace] [--native-build <toolchain and flags>] [--wasm-build <toolchain and flags>]')
}

const defaultBody = { radius: 0.3, height: 1.6 }
const positionTolerance = 0.0001
const distanceTolerance = 0.00005
const fractionTolerance = 0.0001
const residualLimit = 0.006
const wasmBytes = await readFile(wasmPath)
const module = new WebAssembly.Module(wasmBytes)
const floor = [-3, -1, -3, 70, 0, 70, 0]
const castBudget = 5

function grid(id, count, cluster, shifting) {
  const columns = Math.ceil(Math.sqrt(count))
  const boxes = [floor]
  const starts = []
  for (let i = 0; i < count; i++) {
    const x = 4 * (i % columns)
    const z = 4 * Math.floor(i / columns)
    starts.push([x + 0.5, 0, z + 0.5])
    if (cluster) {
      boxes.push([x + 2, 0, z - 0.1, x + 2.2, 2, z + 2.2, 0])
      boxes.push([x + 0.1, 0, z + 2, x + 2, 2, z + 2.2, 0])
    }
  }

  const commands = Array.from({ length: 60 }, (_, tick) => {
    const motion = tick % 4 === 0 ? [1.85, 0, 1.55] : tick % 4 === 1 ? [0.08, 0, 0.2]
      : tick % 4 === 2 ? [-0.95, 0, -0.9] : [-0.18, 0, -0.2]
    // Alternate small wall displacements and force a static-tree rebuild every five ticks.
    // This exercises real transform edits without relying on or benchmarking b3World_Step.
    const edits = shifting ? starts.map(([x, , z], i) => [
      1 + 2 * i, x + 1.6 + (tick % 2 === 0 ? 0 : 0.3), 1, z + 0.55, 0
    ]) : []
    return { edits, rebuild: shifting && tick % 5 === 0, desired: starts.map(() => motion) }
  })

  return { id, budget: castBudget, boxes, starts, commands }
}

const toggleGate = {
  id: 'moving-gate-same-tick',
  budget: castBudget,
  boxes: [floor, [1.4, 0, -0.5, 1.6, 2, 0.5, 0]],
  starts: [[0.5, 0, 0]],
  commands: [
    { edits: [], rebuild: false, desired: [[1, 0, 0]] },
    { edits: [[1, 1.5, 1, 2, 0]], rebuild: false, desired: [[1, 0, 0]] },
    { edits: [], rebuild: true, desired: [[-1.6, 0, 0]] },
    { edits: [[1, 1.5, 1, 0, 0]], rebuild: false, desired: [[1, 0, 0]] }
  ]
}

function budgetCase(budget) {
  return {
    id: `cast-budget-${budget}`,
    budget,
    boxes: [floor, [2, 0, -1, 2.2, 2, 2.2, 0], [0, 0, 2, 2, 2, 2.2, 0]],
    starts: [[0.5, 0, 0.5], [1.76, 0, 1]],
    commands: [{ edits: [], rebuild: false, desired: [[2.8, 0, 2.5], [0, 0, 0]] }]
  }
}

// Ground Navigation Lab RECIPE-LONG-FRAME: Preserve two turns in a long frame.
// Double planar metres to fit this runner's 0.3 m capsule radius.
const longFrameStart = [9.5, 0, 6]
const longFrameRoute = [[10, 0, 6], [10, 0, 7.2], [10.1, 0, 7.2]]
const longFrameNotches = [
  [7.54, 0, 6.46, 9.54, 2, 7.66, 0],
  [10.46, 0, 5.54, 12.46, 2, 6.74, 0]
]
const east = distance => [distance, 0, 0]
const north = distance => [0, 0, distance]

function longFrameFixture(id, framePackets) {
  return {
    id,
    budget: castBudget,
    boxes: [floor, ...longFrameNotches],
    starts: [longFrameStart],
    callsPerFrame: framePackets.map(packet => packet.length),
    commands: framePackets.flat().map(delta => ({ edits: [], rebuild: false, desired: [delta] }))
  }
}

function nativeReplay({ boxes, starts, commands, budget, body = defaultBody, crowd }) {
  const rows = [
    [boxes.length, starts.length, commands.length, budget, body.radius, body.height],
    ...(crowd ? [[Number(crowd.peerContacts)]] : []),
    ...boxes,
    ...starts.map((start, actor) => crowd ? [...start, crowd.releases[actor]] : start),
    ...commands.flatMap(({ edits, rebuild, desired }) => [[edits.length, Number(rebuild)], ...edits, ...desired])
  ]
  const actual = spawnSync(native, [crowd ? '--replay-crowd' : '--replay'], {
    input: rows.map(row => row.join(' ')).join('\n') + '\n',
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024
  })
  if (actual.error) throw actual.error
  assert.equal(actual.status, 0, actual.stderr)
  const lines = actual.stdout.trimEnd().split(/\r?\n/)
  assert.equal(lines.length, commands.length * (starts.length + 1))
  return commands.map((_, tick) => {
    const offset = tick * (starts.length + 1)
    const [type, index, indexMs, moverMs] = lines[offset].split(' ')
    assert.equal(type, 'T')
    assert.equal(Number(index), tick)
    const actors = starts.map((_, actor) => {
      const [type, ...values] = lines[offset + actor + 1].split(' ')
      assert.equal(type, 'A')
      return values.map(Number)
    })
    return { indexMs: Number(indexMs), moverMs: Number(moverMs), actors }
  })
}

function wasmReplay({ boxes, starts, commands, budget, body = defaultBody, crowd }) {
  const wasm = openMoverWasm(module)
  wasm.mover_open(body.radius, body.height)
  try {
    const handles = boxes.map(box => wasm.mover_replay_box(...box))
    const positions = starts.map(point => point.slice())
    const proxies = starts.map(() => 0n)
    return commands.map(({ edits, rebuild, desired }, tick) => {
      const started = performance.now()
      for (const [box, ...transform] of edits) wasm.mover_replay_edit(handles[box], ...transform)
      if (rebuild) wasm.mover_replay_rebuild()
      const indexMs = performance.now() - started
      const moverStarted = performance.now()
      if (crowd?.peerContacts) {
        crowd.releases.forEach((release, actor) => {
          if (release === tick) proxies[actor] = wasm.mover_replay_actor(...positions[actor])
        })
      }
      const actors = desired.map((delta, index) => {
        if (crowd && crowd.releases[index] > tick) return [...positions[index].map(Math.fround), 1, 0, 0, 0, 0, 0]
        const pointer = crowd
          ? wasm.mover_replay_crowd_step(...positions[index], ...delta, budget, proxies[index])
          : wasm.mover_replay_step(...positions[index], ...delta, budget)
        const data = [...new Float32Array(wasm.memory.buffer, pointer, 9)]
        positions[index] = data.slice(0, 3)
        return data
      })
      return { indexMs, moverMs: performance.now() - moverStarted, actors }
    })
  } finally {
    wasm.mover_close()
  }
}

function quantiles(samples) {
  const sorted = samples.slice().sort((a, b) => a - b)
  return {
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    max: sorted.at(-1)
  }
}

function digest(rows) {
  return createHash('sha256').update(JSON.stringify(rows.map(row => row.actors))).digest('hex')
}

const fixtures = [
  grid('one-open', 1, false, false),
  grid('64-open', 64, false, false),
  grid('64-clustered', 64, true, false),
  grid('256-clustered-index-edits', 256, true, true),
  toggleGate,
  budgetCase(5),
  budgetCase(1),
  longFrameFixture('lab-long-frame-segmented', [[east(0.5), north(1.2), east(0.1)]]),
  longFrameFixture('lab-long-frame-nine-packets', [
    [east(0.2)], [east(0.2)], [east(0.1), north(0.1)],
    ...Array.from({ length: 5 }, () => [north(0.2)]),
    [north(0.1), east(0.1)]
  ]),
  longFrameFixture('lab-long-frame-chord', [[[0.6, 0, 1.2]]]),
  ...labCrowdFixtures
]

const cases = fixtures.map(fixture => {
  const c = nativeReplay(fixture)
  const wasm = wasmReplay(fixture)
  assert.equal(digest(c), digest(nativeReplay(fixture)), `${fixture.id}: native replay changed`)
  assert.equal(digest(wasm), digest(wasmReplay(fixture)), `${fixture.id}: Wasm replay changed`)

  let casts = 0
  let contacts = 0
  let limited = 0
  let maxCorrection = 0
  let maxResidual = 0
  const maxDifference = { position: 0, fraction: 0, distance: 0 }
  const tolerances = [positionTolerance, positionTolerance, positionTolerance, fractionTolerance, 0, 0,
    distanceTolerance, distanceTolerance, 0]
  for (let tick = 0; tick < c.length; tick++) {
    for (let actor = 0; actor < fixture.starts.length; actor++) {
      const a = c[tick].actors[actor]
      const b = wasm[tick].actors[actor]
      assert.equal(a.length, 9)
      for (let field = 0; field < a.length; field++) {
        const diff = Math.abs(a[field] - b[field])
        assert.ok(diff <= tolerances[field],
          `${fixture.id}, tick ${tick}, actor ${actor}, field ${field}: C ${a[field]}, Wasm ${b[field]}`)
        if (field <= 2) maxDifference.position = Math.max(maxDifference.position, diff)
        if (field === 3) maxDifference.fraction = Math.max(maxDifference.fraction, diff)
        if (field === 6 || field === 7) maxDifference.distance = Math.max(maxDifference.distance, diff)
      }
      assert.ok(a[4] <= fixture.budget)
      casts += a[4]
      contacts += a[5]
      maxCorrection = Math.max(maxCorrection, a[6])
      maxResidual = Math.max(maxResidual, a[7])
      limited += a[8]
    }
  }
  const overlapCeiling = fixture.crowd?.rawOverlapCeilingM ?? residualLimit
  assert.ok(maxResidual <= overlapCeiling, `${fixture.id}: ${maxResidual} m of residual penetration (ceiling ${overlapCeiling} m)`)
  const samples = [c[0], c.at(-1)]
  const crowd = fixture.crowd && {
    ...fixture.crowd,
    observations: { c: crowdObservations(fixture, c), wasm: crowdObservations(fixture, wasm) }
  }
  return {
    id: fixture.id,
    npcs: fixture.starts.length,
    boxes: fixture.boxes.length,
    ticks: fixture.commands.length,
    ...(fixture.callsPerFrame && { callsPerFrame: fixture.callsPerFrame }),
    ...(crowd && { body: fixture.body, crowd }),
    castBudget: fixture.budget,
    index: {
      edits: fixture.commands.reduce((count, tick) => count + tick.edits.length, 0),
      rebuilds: fixture.commands.filter(tick => tick.rebuild).length
    },
    casts, contacts, limited, maxCorrection, maxResidual, maxDifference,
    hashes: { c: digest(c), wasm: digest(wasm) },
    millisecondsPerTick: {
      c: { index: quantiles(c.map(tick => tick.indexMs)), mover: quantiles(c.map(tick => tick.moverMs)) },
      wasm: { index: quantiles(wasm.map(tick => tick.indexMs)), mover: quantiles(wasm.map(tick => tick.moverMs)) }
    },
    samples: values.trace ? { fixture, c, wasm } : samples.map(tick => tick.actors[0]),
    firstActor: c.map(tick => tick.actors[0])
  }
})

const caseInfo = new Map(cases.map(row => [row.id, row]))
const gate = caseInfo.get('moving-gate-same-tick').firstActor
assert.ok(gate[0][3] < 0.9 && gate[1][3] === 1 && gate[3][3] < 0.9, 'same-tick edits must change gate blocking')
const full = caseInfo.get('cast-budget-5')
const constrained = caseInfo.get('cast-budget-1')
assert.ok(constrained.limited > full.limited && constrained.casts < full.casts,
  'one-cast budget should safely drop remaining displacement')
assert.ok(constrained.firstActor[0][2] + 0.05 < full.firstActor[0][2],
  'limited budget should stop short of the full tangential motion')
assert.ok(constrained.maxCorrection > 0.04, 'overlap must still get corrected within the reduced budget')
assert.equal(caseInfo.get('64-open').limited, 0)
assert.ok(caseInfo.get('64-clustered').contacts > caseInfo.get('64-open').contacts)

function assertLongFrameRoute(id, cornerSteps) {
  const { firstActor: trace } = caseInfo.get(id)
  for (const [index, corner] of longFrameRoute.entries()) {
    const [x, y, z] = trace[cornerSteps[index]]
    assert.ok(Math.hypot(x - corner[0], y - corner[1], z - corner[2]) <= positionTolerance,
      `${id} must reach waypoint ${index + 1} within ${positionTolerance} m`)
  }
  assert.ok(trace.every(step => step[3] === 1), `${id} must accept every segment of the safe route`)
}

assertLongFrameRoute('lab-long-frame-segmented', [0, 1, 2])
assertLongFrameRoute('lab-long-frame-nine-packets', [2, 9, 10])
const chord = caseInfo.get('lab-long-frame-chord')
const [chordX, , chordZ, chordFraction] = chord.firstActor[0]
const [endX, , endZ] = longFrameRoute.at(-1)
assert.ok(chordFraction > 0.12 && chordFraction < 0.17 && chord.contacts > 0 && Math.hypot(chordX - endX, chordZ - endZ) > 0.5,
  'the direct chord must hit the first bend and stop short of the safe route endpoint')

const report = {
  schemaVersion: 1,
  build: {
    native: values['native-build'],
    wasm: values['wasm-build'],
    executableSha256: createHash('sha256').update(await readFile(native)).digest('hex'),
    wasmSha256: createHash('sha256').update(wasmBytes).digest('hex')
  },
  wasmRuntime: `Node ${process.versions.node} / V8 ${process.versions.v8}`,
  platform: `${process.platform} ${process.arch}`,
  cpu: cpus()[0]?.model,
  tolerances: { positionM: positionTolerance, distanceM: distanceTolerance, firstFraction: fractionTolerance, residualM: residualLimit },
  actorFields: ['x', 'y', 'z', 'firstFraction', 'casts', 'contacts', 'maxCorrectionM', 'residualM', 'castLimitReached'],
  cases: cases.map(({ firstActor, ...raw }) => raw)
}
await writeFile(out, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
console.log(`Matched C/Wasm across ${cases.length} replay workloads. Wrote ${out}`)
