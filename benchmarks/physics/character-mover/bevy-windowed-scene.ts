import { engine, Material, MeshRenderer, Schemas, Transform } from '@dcl/sdk/ecs'
import type { Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { syncEntity } from '@dcl/sdk/network'
import { isServer } from '~system/EngineApi'
import blockout from './blockout.json'
import settings from './settings.json'
import mesh from './mesh'
import { openNavigation } from './navmesh/runtime.mjs'
import type { Point } from './navmesh/types'
import { blocksBody, canSweep, defaultBodyHeight, type Blockout } from '../recipes/authoritative-navigation/movement'
import { decodeBase64, openMoverWasm } from './mover-wasm.mjs'
import { wasmBase64 } from './wasm-bytes'

type Mover = (from: Point, delta: Point) => Point
type Wasm = {
  memory: { buffer: ArrayBuffer }
  mover_open(radius: number, height: number): void
  mover_box(...geometry: number[]): void
  mover_step(...coordinates: number[]): number
}
declare const WebAssembly: { Module: new(bytes: Uint8Array) => unknown }
declare const performance: { now(): number }

const fixture: Blockout = blockout
const height = fixture.settings.height ?? defaultBodyHeight
const radius = fixture.settings.radius
const period = 160
const tickSeconds = 1 / 20
const ticksPerSample = 40
const replansPerTick = 8
const observation = { from: [7.5, 0, 3.2], to: [7.5, 0, 9.2] } as const
const mark = (value: object) => console.log(`[box3d-windowed] ${JSON.stringify(value)}`)
const actorState = engine.defineComponent('Box3DBenchmarkActor', {
  sequence: Schemas.Int, sentMs: Schemas.String, x: Schemas.Number, z: Schemas.Number
})

declare global {
  var __box3dObserveCrdt: ((milliseconds: number, bytes: number) => void) | undefined
}

function boxMover(): Mover {
  const wasm = openMoverWasm(new WebAssembly.Module(decodeBase64(wasmBase64))) as Wasm
  wasm.mover_open(radius, height)
  const { floor, boxes } = fixture
  wasm.mover_box(floor.min[0], floor.y - 1, floor.min[1], floor.max[0], floor.y, floor.max[1], 0)
  for (const box of boxes) {
    if (blocksBody(fixture, box)) wasm.mover_box(...box.min, ...box.max, box.yaw ?? 0)
  }
  return (from, delta) => {
    const pointer = wasm.mover_step(...from, ...delta)
    const coord = new Float32Array(wasm.memory.buffer, pointer, 3)
    return [coord[0], coord[1], coord[2]]
  }
}

function labMover(from: Point, delta: Point): Point {
  const target: Point = [from[0] + delta[0], from[1] + delta[1], from[2] + delta[2]]
  return canSweep(fixture, fixture.boxes, from, target) ? target : from
}

function drawActor(entity: Entity, parent?: Entity) {
  Transform.create(entity, {
    ...(parent === undefined ? {} : { parent }),
    position: Vector3.create(0, 0.49, 0), scale: Vector3.create(0.27, 0.98, 0.27)
  })
  MeshRenderer.setCylinder(entity)
  Material.setBasicMaterial(entity, { diffuseColor: Color4.create(0.06, 0.92, 0.97, 1) })
}

function resample(route: readonly Point[]): Point[] {
  const horizontal = route.map(([x, , z]) => [x, 0, z] as const)
  const segments = horizontal.slice(1).map((next, index) => {
    const previous = horizontal[index]
    return { previous, next, length: Math.hypot(next[0] - previous[0], next[2] - previous[2]) }
  }).filter(part => part.length > 1e-6)
  const distance = segments.reduce((sum, segment) => sum + segment.length, 0)
  if (distance < 1) throw new Error('Movement benchmark route is empty')
  let segment = 0
  let before = 0
  const outbound = Array.from({ length: period / 2 + 1 }, (_, step): Point => {
    const ahead = distance * step / (period / 2)
    while (segment + 1 < segments.length && ahead > before + segments[segment].length) {
      before += segments[segment++].length
    }
    const { previous, next, length } = segments[segment]
    const fraction = (ahead - before) / length
    return [previous[0] + fraction * (next[0] - previous[0]), 0, previous[2] + fraction * (next[2] - previous[2])]
  })
  return [...outbound, ...outbound.slice(1, -1).reverse()]
}

function emptySample() {
  return { navcatMs: 0, moverMs: 0, ecsMs: 0, crdtMs: 0, crdtBatches: 0, crdtBytes: 0, stepMs: 0, maxRouteErrorM: 0 }
}

export async function mountWindowedProbe() {
  const server = settings.authoritative && (await isServer({})).isServer
  if (settings.authoritative && !server) {
    const rendered = new Set<Entity>()
    let last = 0
    let latencies: number[] = []
    let missed = 0
    engine.addSystem(() => {
      for (const [entity, state, transform] of engine.getEntitiesWith(actorState, Transform)) {
        if (!rendered.has(entity)) {
          drawActor(engine.addEntity(), entity)
          rendered.add(entity)
        }
        const { sequence, sentMs, x, z } = state
        if (sequence <= last || Math.abs(transform.position.x - x) > 0.001 || Math.abs(transform.position.z - z) > 0.001) continue
        if (last > 0) missed += sequence - last - 1
        last = sequence
        const latency = Date.now() - Number(sentMs)
        if (!Number.isFinite(latency) || latency < 0) throw new Error('Invalid local server/client timestamp')
        latencies.push(latency)
      }
      if (latencies.length >= ticksPerSample) {
        mark({ kind: 'delivery', backend: settings.backend, ticks: latencies.length, missed, lastSequence: last,
          visibleActors: rendered.size, receivedOnHostMs: latencies })
        latencies = []
        missed = 0
      }
    })
    return
  }

  const navigation = await openNavigation(mesh)
  const plan = () => navigation.route(observation.from, observation.to)
  const route = plan()
  if (route.status !== 'complete') throw new Error('Windowed benchmark path cannot be planned')
  const points = resample(route.points)
  const move = settings.backend === 'box3d' ? boxMover() : labMover
  const samplePosition = (tick: number, i: number): Point => {
    const p = points[(tick + Math.floor(i * period / settings.actors)) % period]
    // Narrow offsets keep all routes clear of the shared doorway.
    return [p[0] + ((i % 5) - 2) * 0.06, p[1], p[2]]
  }
  const actors = Array.from({ length: settings.actors }, (_, index) => {
    const entity = engine.addEntity()
    const feet = samplePosition(0, index)
    if (server) {
      Transform.create(entity, { position: Vector3.create(...feet) })
      actorState.create(entity, { sequence: 0, sentMs: '0', x: feet[0], z: feet[2] })
      syncEntity(entity, [Transform.componentId, actorState.componentId])
    } else {
      drawActor(entity)
      Transform.getMutable(entity).position = Vector3.create(feet[0], feet[1] + 0.49, feet[2])
    }
    return { entity, feet }
  })

  let sample = emptySample()
  let accumulator = 0
  let completed = 0
  let scheduled = 0
  let lastMissed = 0
  globalThis.__box3dObserveCrdt = (milliseconds, bytes) => {
    sample.crdtMs += milliseconds
    sample.crdtBytes += bytes
    sample.crdtBatches++
  }
  mark({ kind: 'start', backend: settings.backend, authoritative: server, actors: actors.length, period,
    tickSeconds, replansPerTick, route: route.points, camera: settings.camera })

  engine.addSystem((dt) => {
    accumulator += dt
    if (accumulator < tickSeconds) return
    // Run one simulation tick per eligible update. Count skipped intervals explicitly.
    const due = Math.floor(accumulator / tickSeconds)
    accumulator -= due * tickSeconds
    scheduled += due
    const stepStarted = performance.now()
    let started = stepStarted
    for (let i = 0; i < replansPerTick; i++) {
      if (plan().status !== 'complete') throw new Error('Shared navcat route changed')
    }
    const navcatMs = performance.now() - started
    const deltas = actors.map((_, i): Point => {
      const current = samplePosition(completed, i)
      const next = samplePosition(completed + 1, i)
      return [next[0] - current[0], next[1] - current[1], next[2] - current[2]]
    })
    started = performance.now()
    actors.forEach((actor, index) => { actor.feet = move(actor.feet, deltas[index]) })
    const moverMs = performance.now() - started
    started = performance.now()
    const sentMs = server ? Date.now().toString() : ''
    actors.forEach(({ entity, feet: [x, y, z] }, index) => {
      Transform.getMutable(entity).position = Vector3.create(x, y + (server ? 0 : 0.49), z)
      if (server && index === 0) actorState.createOrReplace(entity, { sequence: completed + 1, sentMs, x, z })
    })
    const ecsMs = performance.now() - started
    completed++
    sample.navcatMs += navcatMs
    sample.moverMs += moverMs
    sample.ecsMs += ecsMs
    sample.stepMs += performance.now() - stepStarted
    for (let i = 0; i < actors.length; i++) {
      const [x, y, z] = actors[i].feet
      const desired = samplePosition(completed, i)
      const error = Math.hypot(x - desired[0], y - desired[1], z - desired[2])
      if (!Number.isFinite(error) || error > 0.12) throw new Error(`Actor ${i} diverged ${error} m from the shared route`)
      sample.maxRouteErrorM = Math.max(sample.maxRouteErrorM, error)
    }
    if (completed % ticksPerSample === 0) {
      const missedTicks = scheduled - completed - lastMissed
      mark({ kind: 'sample', backend: settings.backend, authoritative: server,
        ...sample, missedTicks, ticks: ticksPerSample, lastSequence: completed,
        clockMs: Date.now(), subject: actors[0].feet })
      lastMissed = scheduled - completed
      sample = emptySample()
    }
  })
}
