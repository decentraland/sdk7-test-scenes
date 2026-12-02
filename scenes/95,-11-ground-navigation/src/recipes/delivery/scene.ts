import {
  Billboard, BillboardMode, engine, Material, MeshCollider, MeshRenderer, TextShape, Transform,
  VisibilityComponent, type Entity
} from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import type { Backend, Point } from '../../navmesh/types'
import { slabPose } from '../../procedural/drawing'
import type { Slab } from '../../procedural/layout'
import type { LiveRecipe } from '../types'
import {
  BLOCKER, DELIVERY_PROFILES, DOOR, HELPER_START, LOWER_SUPPORT, openDeliveryMap, RAMP, START, SWITCH, UPPER_SUPPORT,
  type DeliveryMap
} from './map'
import { createDeliveryRun, DELIVERY_CASES, deliveryProfileFor, verifyDeliveryRun } from './run'

const backends: readonly Backend[] = ['navcat', 'detour']
const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)

export const helperDeliveryTest: LiveRecipe = {
  id: 'htn-helper-delivery',
  label: 'Helper door delivery',
  mount(report, setActions) {
    const ids: Entity[] = []
    let disposed = false, busy = false
    let backendIndex = 0, variantIndex = 0
    let map: DeliveryMap | undefined
    let run: ReturnType<typeof createDeliveryRun> | undefined
    let door: Entity | undefined, obstruction: Entity | undefined, rampLock: Entity | undefined
    let prepMs = 0, peakFrameMs = 0

    function shape(point: Point, size: Point, color: string, solid = false, cylinder = false) {
      const id = engine.addEntity()
      ids.push(id)
      Transform.create(id, { position: vec(point), scale: vec(size) })
      if (cylinder) MeshRenderer.setCylinder(id)
      else MeshRenderer.setBox(id)
      if (solid) MeshCollider.setBox(id)
      Material.setBasicMaterial(id, { diffuseColor: Color4.fromHexString(color) })
      return id
    }
    function surface(slab: Slab, color: string) {
      const pose = slabPose(slab)
      const id = shape(pose.position, pose.scale, color, true)
      Transform.getMutable(id).rotation = pose.rotation
    }
    function remove(id: Entity | undefined) {
      if (id === undefined) return
      engine.removeEntity(id)
      ids.splice(ids.indexOf(id), 1)
    }
    for (const slab of LOWER_SUPPORT) surface(slab, '#495b72')
    surface(UPPER_SUPPORT, '#668085')
    surface(DOOR.support, '#77709c')
    surface(RAMP.support, '#4e8c83')
    const doorX = DOOR.from.point[0], thresholdZ = DOOR.support.z0
    const jamb = (DOOR.support.x1 - DOOR.support.x0 - DOOR.opening) / 2
    for (const side of [-1, 1]) {
      shape([doorX + side * (DOOR.opening + jamb) / 2, .67, thresholdZ], [jamb, 1.34, .14], '#74566b', true)
    }
    shape([SWITCH.point[0], .025, SWITCH.point[2]], [.6, .05, .6], '#7de9be')
    shape([12.4, 3.025, 12], [.85, .05, .85], '#ffd371')
    shape([12.4, .025, 12], [.85, .05, .85], '#c28d5b')
    const carrier = shape(START.point, [.47, .57, .47], '#ffc969', false, true)
    const helper = shape(HELPER_START.point, [.47, .57, .47], '#7de9db', false, true)
    VisibilityComponent.create(helper, { visible: true })
    const parcel = shape(START.point, [.25, .25, .25], '#f88d55')
    const log = engine.addEntity()
    ids.push(log)
    Transform.create(log, { position: Vector3.create(7.5, 4, 8.6) })
    TextShape.create(log, { text: '', fontSize: 2, textColor: Color4.White() })
    Billboard.create(log, { billboardMode: BillboardMode.BM_ALL })

    function put(id: Entity, [x, y, z]: Point, above: number) {
      Transform.getMutable(id).position = Vector3.create(x, y + above, z)
    }
    function showDoor(open: boolean) {
      if (open) {
        remove(door)
        door = undefined
      } else if (door === undefined) {
        door = shape([doorX, .67, thresholdZ], [DOOR.opening, 1.34, .14], '#b47695', true)
      }
    }
    function resetVisuals() {
      showDoor(false)
      remove(obstruction)
      obstruction = undefined
      remove(rampLock)
      rampLock = undefined
      const variant = DELIVERY_CASES[variantIndex]
      const kind = variant.id
      const profile = deliveryProfileFor(variant)
      const unavailable = kind === 'lower-drop' || kind === 'wait'
      if (unavailable) rampLock = shape([RAMP.from.point[0], .65, 6.48], [2.08, 1.3, .14], '#b47695', true)
      VisibilityComponent.getMutable(helper).visible = !unavailable
      const width = DELIVERY_PROFILES[profile] * 2
      Transform.getMutable(carrier).scale = Vector3.create(width, .57, width)
      Transform.getMutable(parcel).scale = Vector3.create(profile === 'bulky' ? width : .25, .25, .25)
      put(carrier, START.point, .29)
      put(helper, HELPER_START.point, .29)
      put(parcel, START.point, .68)
      TextShape.getMutable(log).text = 'Choose a delivery case'
    }
    function actions() {
      if (disposed || busy) return
      setActions([
        { label: backends[backendIndex], run: () => {
          if (disposed || busy) return
          backendIndex = (backendIndex + 1) % backends.length
          actions()
        } },
        { label: DELIVERY_CASES[variantIndex].label, run: () => {
          if (disposed || busy) return
          variantIndex = (variantIndex + 1) % DELIVERY_CASES.length
          resetVisuals()
          actions()
        } },
        { label: 'Run delivery', run: () => { void start() } }
      ])
    }
    function stop() {
      run?.dispose()
      run = undefined
      map?.dispose()
      map = undefined
      busy = false
    }
    function fail(error: unknown) {
      stop()
      if (!disposed) {
        report({ status: 'fail', detail: String(error) })
        actions()
      }
    }
    async function start() {
      if (disposed || busy) return
      busy = true
      setActions(undefined)
      const began = Date.now()
      try {
        resetVisuals()
        const next = await openDeliveryMap(backends[backendIndex])
        if (disposed) { next.dispose(); return }
        prepMs = Date.now() - began
        peakFrameMs = 0
        map = next
        run = createDeliveryRun(next, DELIVERY_CASES[variantIndex])
      } catch (error) {
        fail(error)
      }
    }
    function update(dt: number) {
      if (!run) return
      const start = Date.now()
      try {
        run.step(Math.min(dt, .05))
        showDoor(run.doorOpen)
        if (run.corridorBlocked && obstruction === undefined) {
          const [x0, z0, x1, z1] = BLOCKER
          obstruction = shape([(x0 + x1) / 2, .45, (z0 + z1) / 2], [x1 - x0, .9, z1 - z0], '#bd796b', true)
        }
        put(carrier, run.carrier.point, .29)
        put(helper, run.helper.point, .29)
        put(parcel, run.delivered?.point ?? run.carrier.point, run.delivered ? .13 : .68)
        VisibilityComponent.getMutable(helper).visible = run.helperAvailable
        const recent = run.trace[run.trace.length - 1]
        const detail = recent.reason === 'partial-route' ? 'partial refused' : recent.route ?? recent.reason
        TextShape.getMutable(log).text = run.profile + ' · HTN ' + run.method + '\nHFSM ' + run.hfsm +
          '\nNav r' + recent.revision + ' · ' + detail
        peakFrameMs = Math.max(peakFrameMs, Date.now() - start)
        if (run.done) {
          const variant = DELIVERY_CASES[variantIndex]
          verifyDeliveryRun(run, variant)
          const { resumeSeconds, ...stats } = run.metrics
          const backend = backends[backendIndex]
          console.log('[ground-delivery] ' + JSON.stringify({ backend, variant: variant.id, profile: run.profile, trace: run.trace,
            outcome: run.outcome, delivered: run.delivered, metrics: { ...stats, resumeSeconds, prepMs, peakFrameMs } }))
          report({
            status: 'pass',
            detail: backend + ' · ' + variant.id + '\n' + run.method + ' · ' + run.outcome + '\n' +
              'Floor ' + run.carrier.floor + ' · discarded ' + (stats.staleRejected + stats.wrongFloorRejected + stats.partialRejected),
            metrics: { ...stats, resumeMs: (resumeSeconds ?? 0) * 1000, prepMs, peakFrameMs }
          })
          stop()
          actions()
        }
      } catch (error) {
        fail(error)
      }
    }
    resetVisuals()
    actions()
    engine.addSystem(update)
    return () => {
      disposed = true
      engine.removeSystem(update)
      stop()
      for (const id of ids.splice(0)) engine.removeEntity(id)
    }
  }
}
