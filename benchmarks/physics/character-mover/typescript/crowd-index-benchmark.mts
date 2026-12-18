import assert from 'node:assert/strict'
import { availableParallelism, cpus, release } from 'node:os'
import { performance } from 'node:perf_hooks'
import { createCharacterMover, type StaticCapsule, type StaticCollider, type Vec3 } from './index.js'
import { createNpcContactTick, type NpcContactStep } from '../../../../scenes/95,-11-ground-navigation/src/recipes/box3d-npc-contact-tick.js'
import { longFrameExample } from '../../../../scenes/95,-11-ground-navigation/src/character-mover/examples/move-budget.js'

const standing = { radius: 0.3, height: 1.6 }
const warmupTicks = 12
const measuredTicks = 40
const spacing = 0.9
const stepLength = 0.22
const counts = [32, 64, 128, 256]
const floor: StaticCollider = { min: [-1, -1, -1], max: [24, 0, 35] }

function proxy(id: number, [x, y, z]: Vec3): StaticCapsule & { id: number } {
  return { id, kind: 'capsule', radius: standing.radius,
    a: [x, y + standing.radius, z], b: [x, y + standing.height - standing.radius, z] }
}

function stats(samples: number[]) {
  const sorted = samples.sort((a, b) => a - b)
  const percentile = (q: number) => Number(sorted[Math.ceil(sorted.length * q) - 1].toFixed(3))
  return { p50: percentile(0.5), p95: percentile(0.95) }
}

function benchmark(count: number) {
  const actors = Array.from({ length: count }, (_, id) => ({
    id, position: [id % 8 * spacing, 0, Math.floor(id / 8) * spacing] as Vec3,
  }))
  const intents = new Map(actors.map(({ id }): [number, Vec3] => [id, [id % 2 === 0 ? stepLength : -stepLength, 0, 0]]))
  const before = createCharacterMover(standing, [floor])
  const after = createCharacterMover(standing, [floor])

  function run(incremental: boolean) {
    const mover = incremental ? after : before
    const positions = actors.map(({ position }) => position)
    const results: NpcContactStep[] = []
    let updateMs = 0
    let moveMs = 0
    let rebuild = true
    for (const { id, position: start } of actors) {
      let mark = performance.now()
      if (incremental ? id === 0 : rebuild) {
        mover.setMovingColliders(positions.map((position, slot) => proxy(slot, position)), { incremental })
      }
      updateMs += performance.now() - mark

      mark = performance.now()
      const attempt = mover.move(start, intents.get(id)!, { excludeId: id })
      moveMs += performance.now() - mark

      const accepted = attempt.maxResidualOverlap <= 0.006
      const position = accepted ? attempt.position : start
      results.push({ ...attempt, id, position, accepted, blocked: !accepted || attempt.firstFraction < 1 })
      mark = performance.now()
      rebuild = position.some((value, axis) => value !== start[axis])
      if (rebuild) {
        positions[id] = position
        if (incremental) mover.updateMovingCollider(id, proxy(id, position))
      }
      updateMs += performance.now() - mark
    }
    return { updateMs, moveMs, results }
  }

  const expected = createNpcContactTick(standing, [floor], actors).tick(intents)
  assert.deepEqual(run(false).results, expected)
  assert.deepEqual(run(true).results, expected)

  const fullRebuild = { update: [] as number[], move: [] as number[] }
  const refit = { update: [] as number[], move: [] as number[] }
  for (let tick = 0; tick < warmupTicks + measuredTicks; tick++) {
    // Alternate execution order to avoid giving either variant the first or second slot throughout.
    for (const incremental of tick % 2 === 0 ? [false, true] : [true, false]) {
      const measured = run(incremental)
      if (tick >= warmupTicks) {
        const samples = incremental ? refit : fullRebuild
        samples.update.push(measured.updateMs)
        samples.move.push(measured.moveMs)
      }
    }
  }
  return { count, blockedNpcs: expected.filter(result => result.blocked).length,
    fullRebuildMs: { update: stats(fullRebuild.update), move: stats(fullRebuild.move) },
    refitMs: { update: stats(refit.update), move: stats(refit.move) } }
}

const { body, start, command, obstacles } = longFrameExample
const longFrame = createCharacterMover(body, obstacles).move(start, command)
assert.equal(longFrame.castLimitReached, true)
assert.ok(longFrame.remainingDisplacement[0] > 1)

console.log(JSON.stringify({
  environment: { node: process.version, platform: process.platform, osRelease: release(), arch: process.arch,
    cpu: cpus()[0]?.model, logicalCpus: availableParallelism() },
  workload: { warmupTicks, measuredTicks, spacingM: spacing, stepLengthM: stepLength, rosterResetsEachTick: true },
  crowds: counts.map(benchmark),
  longFrame: { command, ...longFrame },
}, null, 2))
