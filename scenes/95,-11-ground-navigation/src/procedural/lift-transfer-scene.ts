import { engine, Material, MeshCollider, MeshRenderer, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import type { Backend, Point } from '../navmesh/types'
import type { LiveRecipe } from '../recipes/types'
import { slabPose } from './drawing'
import type { Slab } from './layout'
import { liftSurfaces, openLiftRun } from './lift-transfer'
import { BLOCKER, CABINS, LIFT_MODES, LIFT_TICK_SECONDS, RIDERS, type LiftMode } from './lift-transfer-layout'

const backends: readonly Backend[] = ['navcat', 'detour']
const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)

export const liftTransferTest: LiveRecipe = {
  id: 'two-lift-transfer',
  label: 'Two timed lifts',
  mount(report, setActions) {
    let backendIndex = 0, modeIndex = 0
    let disposed = false, busy = false
    let run: Awaited<ReturnType<typeof openLiftRun>> | undefined
    let tick = 0, peakFrameMs = 0
    const entities: Entity[] = []
    let cabs: Entity[] = []
    let actors: Entity[] = []

    function removeAll() {
      for (const entity of entities.splice(0)) engine.removeEntity(entity)
    }

    function support(slab: Slab, color: string) {
      const { position, scale, rotation } = slabPose(slab)
      const entity = engine.addEntity()
      entities.push(entity)
      Transform.create(entity, { position: vec(position), scale: vec(scale), rotation })
      MeshRenderer.setBox(entity)
      MeshCollider.setBox(entity)
      Material.setBasicMaterial(entity, { diffuseColor: Color4.fromHexString(color) })
      return entity
    }

    function marker(point: Point, color: string) {
      const entity = engine.addEntity()
      entities.push(entity)
      Transform.create(entity, { scale: Vector3.create(.5, .55, .5) })
      MeshRenderer.setCylinder(entity)
      Material.setBasicMaterial(entity, { diffuseColor: Color4.fromHexString(color) })
      positionActor(entity, point)
      return entity
    }
    function positionActor(entity: Entity, [x, y, z]: Point) {
      Transform.getMutable(entity).position = vec([x, y + .28, z])
    }

    function reset(mode: LiftMode) {
      removeAll()
      const floorColors = ['#52617c', '#a28f58', '#52617c']
      liftSurfaces(mode).forEach((slab, i) => support(slab, floorColors[i] ?? '#467e74'))
      cabs = CABINS.map((slab, i) => support(slab, i ? '#6c77db' : '#c36bab'))
      actors = RIDERS.slice(0, mode === 'Transfer and queue' ? 2 : 1).map(({ from }, i) =>
        marker(from, i ? '#68e2ff' : '#ffe07a'))
      if (mode !== 'Transfer and queue') marker(BLOCKER, '#f47656')
    }

    function actions() {
      if (disposed) return
      setActions([
        { label: backends[backendIndex], run: () => {
          if (disposed || busy) return
          backendIndex = (backendIndex + 1) % backends.length
          reset(LIFT_MODES[modeIndex])
          actions()
        } },
        { label: LIFT_MODES[modeIndex], run: () => {
          if (disposed || busy) return
          modeIndex = (modeIndex + 1) % LIFT_MODES.length
          reset(LIFT_MODES[modeIndex])
          actions()
        } },
        { label: 'Run lifts', run: () => { void start() } }
      ])
    }

    async function start() {
      if (disposed || busy) return
      busy = true
      setActions(undefined)
      const mode = LIFT_MODES[modeIndex]
      try {
        reset(mode)
        const next = await openLiftRun(backends[backendIndex], mode)
        if (disposed) return
        run = next
        tick = peakFrameMs = 0
      } catch (error) {
        finish(String(error))
      }
    }

    function finish(error?: string) {
      const result = run
      run = undefined
      busy = false
      if (disposed) return
      const outcomes = result?.riders.map(({ outcome }) => outcome).join(' / ')
      report({
        status: error ? 'fail' : 'pass',
        detail: error ?? (backends[backendIndex] + ' · ' + outcomes + '\n' +
          (LIFT_MODES[modeIndex] === 'Transfer and queue'
            ? 'Both riders arrived. The second waited for a free landing.'
            : 'No lift transfer fit the landing reservation.')),
        metrics: result && {
          arrivals: result.riders.filter(({ arrival }) => arrival !== undefined).length,
          landingWaitSeconds: result.riders.reduce((sum, rider) => sum + rider.waitTicks * LIFT_TICK_SECONDS, 0),
          lastArrivalSeconds: Math.max(0, ...result.riders.map(({ arrival }) => (arrival ?? 0) * LIFT_TICK_SECONDS)),
          bakeMs: result.bakeMs, planMs: result.planMs, peakFrameMs
        }
      })
      actions()
    }

    function update(dt: number) {
      if (!run) return
      const before = Date.now()
      try {
        tick = Math.min(tick + Math.min(dt, .05) / LIFT_TICK_SECONDS, run.endTick)
        const { actors: samples, heights } = run.frame(tick)
        cabs.forEach((cab, i) => { Transform.getMutable(cab).position.y = heights[i] - .06 })
        samples.forEach(({ point }, i) => positionActor(actors[i], point))
        peakFrameMs = Math.max(peakFrameMs, Date.now() - before)
        if (tick >= run.endTick) finish()
      } catch (error) {
        finish(String(error))
      }
    }

    reset(LIFT_MODES[modeIndex])
    engine.addSystem(update)
    actions()
    return () => {
      disposed = true
      run = undefined
      engine.removeSystem(update)
      removeAll()
    }
  }
}
