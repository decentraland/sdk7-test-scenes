import { engine, Material, MeshRenderer, Schemas, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { syncEntity } from '@dcl/sdk/network'
import { AUTH_SERVER_PEER_ID } from '@dcl/sdk/network/message-bus-sync'
import { isServer } from '~system/EngineApi'
import fixture from './blockout.json'
import mesh from './mesh'
import { openNavigation } from './navmesh/runtime.mjs'
import { backupBlocker, createNavigationDemo, demoRuns, door, repairForMode, thinWall, tickSeconds } from './recipes/authoritative-navigation/demo'
import { defaultBodyHeight, type Blockout, type Box } from './recipes/authoritative-navigation/movement'
import { createRepairQueue } from './recipes/authoritative-navigation/repair-queue'

const blockout: Blockout = fixture

const BotState = engine.defineComponent('NavigationDemoBot', {
  scenario: Schemas.String, mode: Schemas.String, outcome: Schemas.String, action: Schemas.String,
  gateClosed: Schemas.Boolean, wallAdded: Schemas.Boolean
})

function box({ min, max }: Box, color: Color4) {
  const entity = engine.addEntity()
  Transform.create(entity, {
    position: Vector3.create((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2),
    scale: Vector3.create(max[0] - min[0], max[1] - min[1], max[2] - min[2])
  })
  MeshRenderer.setBox(entity)
  Material.setPbrMaterial(entity, { albedoColor: color })
  return entity
}

function drawPreview() {
  blockout.boxes.forEach((shape) => box(shape, Color4.Gray()))
  const gate = box(door, Color4.Red())
  const backup = box(backupBlocker, Color4.Red())
  const wall = box(thinWall, Color4.Red())
  let bot: ReturnType<typeof engine.addEntity> | undefined
  let label: ReturnType<typeof engine.addEntity> | undefined
  let text = ''
  engine.addSystem(() => {
    const synced = engine.getEntitiesWith(BotState, Transform)[Symbol.iterator]().next().value
    const state = synced?.[1]
    if (synced && state && bot === undefined) {
      bot = engine.addEntity()
      const height = blockout.settings.height ?? defaultBodyHeight
      const diameter = blockout.settings.radius * 2
      Transform.create(bot, { parent: synced[0], position: Vector3.create(0, height / 2, 0), scale: Vector3.create(diameter, height, diameter) })
      MeshRenderer.setCylinder(bot)
      Material.setPbrMaterial(bot, { albedoColor: Color4.create(0, .8, 1, 1) })
      label = engine.addEntity()
      Transform.create(label, { parent: synced[0], position: Vector3.create(0, 2.3, 0) })
      TextShape.create(label, { text: '' })
    }
    const next = state ? `${state.scenario} (${state.mode}): ${state.action}` : ''
    if (label !== undefined && next !== text) {
      text = next
      TextShape.getMutable(label).text = next
      if (synced && (state?.outcome === 'arrived' || state?.outcome === 'stopped')) {
        const { x, y, z } = synced[2].position
        console.log(`[navigation-demo-client] ${text} at ${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`)
      }
    }
    const showGate = state?.gateClosed ?? false
    const showBackup = showGate && state?.scenario === 'both-blocked'
    const showWall = state?.wallAdded ?? false
    for (const [entity, visible, shape] of [[gate, showGate, door], [backup, showBackup, backupBlocker],
      [wall, showWall, thinWall]] as const) {
      const y = visible ? (shape.min[1] + shape.max[1]) / 2 : -2
      if (Transform.get(entity).position.y !== y) Transform.getMutable(entity).position.y = y
    }
  })
}

export async function main() {
  // Wait for the runtime role before creating or syncing any authoritative state.
  if (!(await isServer({})).isServer) {
    drawPreview()
    return
  }
  const navigation = await openNavigation(mesh)
  const repairs = createRepairQueue()
  let runIndex = 0
  const createRun = ({ scenario, mode }: typeof demoRuns[number]) =>
    createNavigationDemo(navigation, blockout, scenario, repairs, repairForMode(mode))
  let run = demoRuns[runIndex]
  let demo = createRun(run)
  let action = 'starting'
  const mover = engine.addEntity()
  const serverWrite = ({ senderAddress }: { senderAddress: string }) =>
    senderAddress.toLowerCase() === AUTH_SERVER_PEER_ID.toLowerCase()
  BotState.validateBeforeChange(serverWrite)
  Transform.validateBeforeChange(mover, serverWrite)
  Transform.create(mover, { position: Vector3.create(...demo.state().position) })
  BotState.create(mover, { ...run, outcome: 'working', action, gateClosed: false, wallAdded: false })
  syncEntity(mover, [Transform.componentId, BotState.componentId])

  let accumulator = 0
  let rest = 0
  engine.addSystem((dt) => {
    accumulator = Math.min(accumulator + dt, 0.25)
    if (accumulator < tickSeconds) return
    while (accumulator >= tickSeconds) {
      accumulator -= tickSeconds
      for (const event of demo.tick()) {
        if (event.kind === 'stop') action = 'safe stop'
        else if (event.kind === 'repair') action = `repair ${event.target} via ${event.method} (${event.reason})`
        else if (event.kind === 'repair-queued') action = `waiting to repair ${event.target} (${event.reason})`
        else action = `${event.kind} ${event.target}${event.kind === 'blocked' ? ` (${event.reason})` : ''}`
        console.log(`[navigation-demo] ${run.scenario} (${run.mode}) ${action}`)
      }
      const state = demo.state()
      const [x, y, z] = state.position
      const position = Transform.get(mover).position
      if (position.x !== x || position.y !== y || position.z !== z) {
        Transform.getMutable(mover).position = Vector3.create(x, y, z)
      }
      const previous = BotState.get(mover)
      if (previous.scenario !== run.scenario || previous.mode !== run.mode || previous.outcome !== state.outcome ||
          previous.action !== action || previous.gateClosed !== state.gateClosed || previous.wallAdded !== state.wallAdded) {
        BotState.createOrReplace(mover, { ...run, outcome: state.outcome, action, gateClosed: state.gateClosed, wallAdded: state.wallAdded })
      }
      if (state.outcome !== 'working') {
        rest += tickSeconds
        if (rest < 2) continue
        runIndex = (runIndex + 1) % demoRuns.length
        run = demoRuns[runIndex]
        demo = createRun(run)
        rest = 0
        action = 'starting'
      }
    }
    // Catch-up movement steps still share one repair dispatch budget per server update.
    if (repairs.pending) repairs.drain()
  })
}
