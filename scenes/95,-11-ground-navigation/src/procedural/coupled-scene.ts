import { engine, Material, MeshCollider, MeshRenderer, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import type { Point } from '../navmesh/types'
import type { LiveRecipe } from '../recipes/types'
import type { Rect } from './clearance'
import { createCoupledRun } from './coupled-run'
import { COUPLED_ACTORS, COUPLED_BACKENDS, COUPLED_FLOORS, COUPLED_STATES, coupledFloor, openCoupledTopology } from './coupled-topology'

const colors = ['#ffd071', '#62dff9', '#92ed96'].map(Color4.fromHexString)
const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)

export const coupledTopologyTest: LiveRecipe = {
  id: 'coupled-floor-topology',
  label: 'Coupled floor edits',
  mount(report, setActions) {
    const floors: Entity[] = []
    const bridges: [Entity?, Entity?] = []
    const actors: Entity[] = []
    let mode = 0
    let disposed = false
    let starting = false
    let nav: Awaited<ReturnType<typeof openCoupledTopology>> | undefined
    let run: ReturnType<typeof createCoupledRun> | undefined
    let shown: typeof COUPLED_STATES[number] | undefined
    let clock = 0
    let editStarted = 0, changeMs = 0, peakMs = 0

    function clear(entities: Entity[]) {
      for (const entity of entities.splice(0)) engine.removeEntity(entity)
    }
    function createSupport([x0, z0, x1, z1]: Rect, y: number, color: string) {
      const entity = engine.addEntity()
      Transform.create(entity, {
        position: Vector3.create((x0 + x1) / 2, y - .06, (z0 + z1) / 2),
        scale: Vector3.create(x1 - x0, .12, z1 - z0)
      })
      MeshRenderer.setBox(entity)
      MeshCollider.setBox(entity)
      Material.setBasicMaterial(entity, { diffuseColor: Color4.fromHexString(color) })
      return entity
    }
    function drawFloor(topology: typeof COUPLED_STATES[number]) {
      for (const floor of COUPLED_FLOORS) {
        const { y, fixed, bridge } = coupledFloor(floor, topology[floor])
        if (!shown) {
          for (const rect of fixed) floors.push(createSupport(rect, y, floor ? '#486996' : '#575065'))
        }
        if (shown?.[floor] === topology[floor]) continue
        const previous = bridges[floor]
        if (previous !== undefined) engine.removeEntity(previous)
        bridges[floor] = bridge ? createSupport(bridge, y, '#a570ac') : undefined
      }
      shown = topology
    }
    function drawActors(points: readonly Point[]) {
      if (!actors.length) {
        for (const color of colors) {
          const entity = engine.addEntity()
          actors.push(entity)
          Transform.create(entity, { scale: Vector3.create(.6, .32, .6) })
          MeshRenderer.setCylinder(entity)
          Material.setBasicMaterial(entity, { diffuseColor: color })
        }
      }
      for (const [i, [x, y, z]] of points.entries()) {
        Transform.getMutable(actors[i]).position = vec([x, y + .18, z])
      }
    }
    function actions() {
      if (disposed) return
      setActions([
        { label: COUPLED_BACKENDS[mode], run: () => {
          if (disposed || starting || run) return
          mode = (mode + 1) % COUPLED_BACKENDS.length
          actions()
        } },
        { label: 'Run two-floor edit', run: () => { void start() } }
      ])
    }
    function stop() {
      run = undefined
      nav?.dispose()
      nav = undefined
    }
    async function start() {
      if (disposed || starting || run) return
      starting = true
      setActions(undefined)
      drawFloor(COUPLED_STATES[0])
      drawActors(COUPLED_ACTORS.map(({ from }) => from))
      try {
        const next = await openCoupledTopology(COUPLED_BACKENDS[mode])
        if (disposed) {
          next.dispose()
          return
        }
        nav = next
        run = createCoupledRun(next)
        clock = editStarted = changeMs = peakMs = 0
      } catch (error) {
        stop()
        if (!disposed) report({ status: 'fail', detail: String(error) })
      } finally {
        starting = false
        if (!run) actions()
      }
    }
    function update(dt: number) {
      if (!run) return
      const current = run
      const began = Date.now()
      try {
        const seconds = Math.min(dt, .05)
        clock += seconds
        current.walk(seconds)
        if (current.phase < 6 && clock >= (current.phase === 0 ? .35 : .24)) {
          if (current.phase === 0) editStarted = Date.now()
          current.advance()
          if (current.world !== shown) drawFloor(current.world)
          if (current.phase === 6) changeMs = Date.now() - editStarted
          clock = 0
        }
        drawActors(current.actors.map(({ position }) => position))
        peakMs = Math.max(peakMs, Date.now() - began)
        if (current.phase === 6 && current.arrivals === 3) {
          report({
            status: 'pass',
            detail: COUPLED_BACKENDS[mode] + ' · 3 NPCs arrived\nOld lower path stopped. Upper bypass stayed open.\nRevision 2 published. One stale result dropped.',
            metrics: { arrived: current.arrivals, revision: current.revision, staleRejected: current.staleRejected, editToRouteMs: changeMs, peakCallbackMs: peakMs }
          })
          stop()
          actions()
        }
      } catch (error) {
        stop()
        report({ status: 'fail', detail: String(error) })
        actions()
      }
    }
    drawFloor(COUPLED_STATES[0])
    drawActors(COUPLED_ACTORS.map(({ from }) => from))
    engine.addSystem(update)
    actions()
    return () => {
      disposed = true
      engine.removeSystem(update)
      stop()
      clear(actors)
      clear(floors)
      for (const bridge of bridges) if (bridge !== undefined) engine.removeEntity(bridge)
    }
  }
}
