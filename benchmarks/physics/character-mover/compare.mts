import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

type Point = [number, number, number]
type Box = { min: Point; max: Point; yaw?: number }
type Floor = { min: [number, number]; max: [number, number]; y: number }
type LabLayout = { floor: Floor; boxes: Box[]; settings: { radius: number; height: number } }
type Fixture = {
  id: string; start: Point; boxes: Box[]; desired: Point[]
  expect: { lab: Point; box3d: [Point, Point] }
}
type Fixtures = { units: string; body: LabLayout['settings']; floor: Floor; cases: Fixture[] }
type Workload = Pick<Fixture, 'id' | 'start' | 'boxes' | 'desired'>

const box3dRevision = '8441b4a06d6d09dcfb0b0f704df4d847d1437b92'
const benchmarkMode = process.argv.includes('--benchmark')
const [nativeExecutable, labRoot, outputPath] = process.argv.slice(2).filter(arg => arg !== '--benchmark')
if (!nativeExecutable || !labRoot) {
  throw new Error('Usage: tsx compare.mts <native executable> <Ground Navigation Lab dir> [results.json] [--benchmark]')
}

const executable = resolve(nativeExecutable)
const movement = resolve(labRoot, 'src/recipes/authoritative-navigation/movement.ts')
const { canSweep } = await import(pathToFileURL(movement).href) as {
  canSweep(layout: LabLayout, boxes: Box[], start: Point, end: Point): boolean
}
const fixtures: Fixtures = JSON.parse(readFileSync(new URL(
  '../../../scenes/95,-11-ground-navigation/src/character-mover/examples/box-fixtures.json', import.meta.url), 'utf8'))
const { floor, body, cases } = fixtures
const ground: Box = { min: [floor.min[0], floor.y - 1, floor.min[1]], max: [floor.max[0], floor.y, floor.max[1]] }

function nativeInput(workloads: Workload[]) {
  const input = [workloads.length]
  for (const fixture of workloads) {
    const boxes = [ground, ...fixture.boxes]
    input.push(boxes.length, fixture.desired.length, body.radius, body.height, ...fixture.start)
    for (const box of boxes) input.push(...box.min, ...box.max, box.yaw ?? 0)
    for (const delta of fixture.desired) input.push(...delta)
  }
  return `${input.join(' ')}\n`
}

function run(program: string, args: string[], input?: string) {
  const result = spawnSync(program, args, { input, encoding: 'utf8' })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${program} exited with ${result.status ?? result.signal}\n${result.stderr}`)
  }
  return result.stdout.trim()
}

const labRevision = run('git', ['-C', labRoot, 'rev-parse', 'HEAD'])
if (benchmarkMode) {
  runBenchmark()
} else {
  comparePositions()
}

function comparePositions() {
  const nativeRows = run(executable, [], nativeInput(cases)).split(/\r?\n/)
  let row = 0
  const results = cases.map((fixture, caseIndex) => {
    const layout = { floor, settings: body, boxes: fixture.boxes }
    let labPosition = fixture.start
    const steps = fixture.desired.map((desired, stepIndex) => {
      const target: Point = [labPosition[0] + desired[0], labPosition[1] + desired[1], labPosition[2] + desired[2]]
      const accepted = canSweep(layout, fixture.boxes, labPosition, target)
      if (accepted) labPosition = target
      const fields = nativeRows[row++]?.split(/\s+/).map(Number)
      assert(fields?.length === 10 && fields.every(Number.isFinite), `Invalid native row at ${fixture.id}/${stepIndex}`)
      const [caseNumber, stepNumber, x, y, z, castFraction, casts, planes, maxCorrection, residualOverlap] = fields
      assert.equal(caseNumber, caseIndex)
      assert.equal(stepNumber, stepIndex)
      assert(castFraction >= 0 && castFraction <= 1, `Invalid cast fraction in ${fixture.id}`)
      assert(residualOverlap <= 0.006, `Excess residual overlap in ${fixture.id}: ${residualOverlap}`)
      return {
        desired,
        lab: { accepted, position: labPosition },
        box3d: { position: [x, y, z], castFraction, casts, planes, maxCorrection, residualOverlap }
      }
    })
    return { id: fixture.id, steps }
  })
  assert.equal(row, nativeRows.length)

  for (let i = 0; i < results.length; i++) {
    const result = results[i]
    const { lab, box3d } = result.steps.at(-1)!
    const expected = cases[i].expect
    assert(lab.position.every((value, axis) => Math.abs(value - expected.lab[axis]) <= 1e-8),
      `${result.id}: Lab finished at ${lab.position}; expected ${expected.lab}`)
    const [min, max] = expected.box3d
    assert(box3d.position.every((value, axis) => min[axis] <= value && value <= max[axis]),
      `${result.id}: Box3D finished at ${box3d.position}; expected within [${min}]–[${max}]`)
  }

  const report = { schemaVersion: 1, box3dRevision, labRevision, units: fixtures.units, body, results }
  save(report)
  console.error(`${results.length} fixtures passed, ${row} movement commands compared`)
}

function save(report: object) {
  const json = `${JSON.stringify(report, null, 2)}\n`
  if (outputPath) writeFileSync(outputPath, json)
  else process.stdout.write(json)
}

function runBenchmark() {
  const samples = 20
  const warmups = 2
  const repeats = 10000
  const distant = Array.from({ length: 128 }, (_, i): Box => {
    const x = 3.6 + (i % 8) * 0.42
    const z = -3.2 + Math.floor(i / 8) * 0.42
    return { min: [x, 0, z], max: [x + 0.2, 2, z + 0.2] }
  })
  const scaled = cases.filter(f => ['open-floor', 'thin-wall-long-tick'].includes(f.id)).map(f => ({
    ...f, id: `${f.id}-128-distant`, boxes: [...distant, ...f.boxes]
  }))
  const workloads = [...cases, ...scaled]
  const nativeRows = run(executable, ['--benchmark'], nativeInput(workloads)).split(/\r?\n/)
  assert.equal(nativeRows.length, workloads.length * 2 * samples)

  function summarize(ns: number[]) {
    const sorted = [...ns].sort((a, b) => a - b)
    return {
      p50: (sorted[samples / 2 - 1] + sorted[samples / 2]) / 2,
      p95: sorted[Math.ceil(samples * 0.95) - 1],
      batchMeans: ns
    }
  }

  const results = workloads.map((f, index) => {
    const layout = { floor, settings: body, boxes: f.boxes }
    const js = []
    let checksum = 0
    for (let sample = -warmups; sample < samples; sample++) {
      let sum = 0
      const start = performance.now()
      for (let repeat = 0; repeat < repeats; repeat++) {
        let position = f.start
        for (const d of f.desired) {
          const target: Point = [position[0] + d[0], position[1] + d[1], position[2] + d[2]]
          if (canSweep(layout, f.boxes, position, target)) position = target
        }
        sum += position[0] + position[1] + position[2]
      }
      const ns = (performance.now() - start) * 1e6 / (repeats * f.desired.length)
      if (sample >= 0) js.push(ns)
      checksum = sum
    }

    function native(mode: number) {
      const offset = (index * 2 + mode) * samples
      const ns = nativeRows.slice(offset, offset + samples).map((line, sample) => {
        const fields = line.split(/\s+/).map(Number)
        assert(fields.length === 5 && fields.every(Number.isFinite), `Invalid native sample in ${f.id}`)
        assert.deepEqual(fields.slice(0, 3), [index, mode, sample])
        assert(fields[3] > 0)
        return fields[3]
      })
      return summarize(ns)
    }

    return {
      id: f.id, staticObstacles: f.boxes.length, commands: f.desired.length,
      lab: { ...summarize(js), checksum }, box3dCast: native(0), box3dMover: native(1)
    }
  })
  save({
    schemaVersion: 1, box3dRevision, labRevision,
    host: { platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model, node: process.version },
    units: 'ns per movement command', warmups, samples, repeats, results
  })
  console.error(`${results.length} workloads timed, ${samples} batches per implementation and workload`)
}
