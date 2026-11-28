import {
  ColliderLayer, engine, GltfContainer, GltfContainerLoadingState, LoadingState, Material, MeshRenderer,
  Transform, type Entity
} from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import type { Point, Route } from '../navmesh/types'
import type { LiveRecipe } from '../recipes/types'
import { createProbeWorld, fromAbove } from '../../tools/sdk-detour-probe/sdk-collision-probes'
import { segmentPose } from './drawing'
import { BRIDGE_METHODS, geometryHoles, inspectBridgeRoute, observeBridgeBreak, openBridge } from './destructible-bridge'
import {
  BRIDGE_FOLLOWER, BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_PHASES, BRIDGE_PROFILES, BRIDGE_RADIUS, BRIDGE_STANDING,
  bridgeEndpoints, bridgeModel
} from './destructible-layout'

const deckY = 1.65
const approachStart = 4.25
const colors = ['#7de8f7', '#ffa859']
const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)
const elevated = ([x, y, z]: Point): Point => [x, y + deckY, z]

export const destructibleBridgeTest: LiveRecipe = {
  id: 'destructible-bridge',
  label: 'Destructible bridge',
  mount(report, setActions) {
    let disposed = false
    let methodIndex = 0
    let phaseIndex = 0
    let activeModel: Entity | undefined
    let queuedModel: { id: Entity; index: number; deadline: number } | undefined
    let driver: Awaited<ReturnType<typeof openBridge>> | undefined
    let pendingEdit = false
    let stale: Route | undefined
    let breakEvent: ReturnType<typeof observeBridgeBreak> | undefined
    let fallSeconds: number | undefined
    let approachSeconds = 0
    const probes = createProbeWorld()
    let collisionCheck: Generator | undefined
    const markers: Entity[] = []
    const lines: Entity[] = []

    function clear(list: Entity[]) {
      for (const id of list.splice(0)) engine.removeEntity(id)
    }

    function marker(point: Point, color: string) {
      const entity = engine.addEntity()
      markers.push(entity)
      Transform.create(entity, { position: vec(elevated([point[0], point[1] + .16, point[2]])), scale: Vector3.create(.43, .3, .43) })
      MeshRenderer.setCylinder(entity)
      Material.setBasicMaterial(entity, { diffuseColor: Color4.fromHexString(color) })
      return entity
    }

    function routeLine(points: readonly Point[], i: number) {
      for (let j = 1; j < points.length; j++) {
        const pose = segmentPose(elevated(points[j - 1]), elevated(points[j]), .07 + i * .07)
        if (!pose) continue
        const entity = engine.addEntity()
        lines.push(entity)
        Transform.create(entity, { position: vec(pose.position), scale: vec(pose.scale), rotation: pose.rotation })
        MeshRenderer.setBox(entity)
        Material.setBasicMaterial(entity, { diffuseColor: Color4.fromHexString(colors[i]) })
      }
    }

    function actions() {
      if (disposed || queuedModel || pendingEdit) return
      setActions([
        { label: BRIDGE_METHODS[methodIndex].label, run: () => {
          if (queuedModel || pendingEdit || disposed) return
          methodIndex = (methodIndex + 1) % BRIDGE_METHODS.length
          reset()
        } },
        { label: driver && phaseIndex + 1 < BRIDGE_PHASES.length ? BRIDGE_PHASES[phaseIndex + 1].label : 'Reset bridge',
          run: () => {
            if (queuedModel || pendingEdit || disposed) return
            if (!driver || phaseIndex === BRIDGE_PHASES.length - 1) reset()
            else queue(phaseIndex + 1)
          } }
      ])
    }

    function reset() {
      driver?.dispose()
      driver = undefined
      breakEvent = undefined
      fallSeconds = undefined
      collisionCheck = undefined
      probes.dispose()
      stale = undefined
      clear(lines)
      queue(0)
    }

    function queue(index: number) {
      setActions(undefined)
      const id = engine.addEntity()
      approachSeconds = 0
      // The next collider loads below the scene. It moves onto the deck when ready.
      Transform.create(id, { position: Vector3.create(0, -24, 0) })
      GltfContainer.create(id, {
        src: bridgeModel(BRIDGE_PHASES[index], BRIDGE_METHODS[methodIndex].geometry),
        visibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
      })
      queuedModel = { id, index, deadline: Date.now() + 12000 }
    }

    function publish() {
      const phase = BRIDGE_PHASES[phaseIndex], method = BRIDGE_METHODS[methodIndex]
      const next = driver!
      const start = Date.now()
      const work = phaseIndex === 0 ? {} : next.update(phase)
      const navMs = Date.now() - start
      const holes = geometryHoles(phase, method.geometry)
      const [from, goal] = bridgeEndpoints(phase)
      const queryStart = Date.now()
      const candidates = BRIDGE_PROFILES.map((profile) => next.route(profile, from, goal))
      const queryMs = Date.now() - queryStart
      const routes = candidates.map((candidate, i) => inspectBridgeRoute(candidate, from, goal, BRIDGE_RADIUS[BRIDGE_PROFILES[i]], holes))
      const pass = routes.every(({ outcome }, i) => outcome === (phase[BRIDGE_PROFILES[i]] ? 'complete' : 'unreachable'))
      if (phaseIndex === 0) stale = next.route('scout', BRIDGE_FOLLOWER, BRIDGE_GOAL)
      clear(lines)
      routes.forEach(({ outcome, points }, i) => { if (outcome === 'complete') routeLine(points, i) })
      report({
        status: pass ? 'pass' : 'fail',
        detail: method.id + ' · ' + phase.label + '\n' + routes.map(({ outcome }, i) => BRIDGE_PROFILES[i] + ' · ' + outcome).join(' / ') +
          (breakEvent ? '\nOne fell. One stopped before the edge.' : ''),
        metrics: { ...work, phase: phaseIndex, navMs, queryMs, staleStopped: breakEvent ? 1 : 0, fell: breakEvent ? 1 : 0 }
      })
      actions()
    }

    function* checkCollider(index: number) {
      const method = BRIDGE_METHODS[methodIndex].id
      for (const [probe, present] of [[BRIDGE_FROM, true], [BRIDGE_STANDING, index === 0]] as const) {
        let matches = false
        for (let attempt = 0; attempt < 8 && !matches; attempt++) {
          const result = yield* probes.cast(fromAbove(vec(elevated(probe)), .35), Vector3.Down(), .6)
          matches = result.hits.some(({ position }) => position && Math.abs(position.y - deckY) < .04) === present
        }
        if (!matches) throw new Error('Collider support differs from the bridge at ' + probe.join(', '))
      }
      console.log('[destructible-bridge-collider] ' + JSON.stringify({ method, phase: index, pass: true }))
    }

    function fail(error: unknown) {
      pendingEdit = false
      driver?.dispose()
      driver = undefined
      clear(lines)
      if (!disposed) {
        report({ status: 'fail', detail: String(error) })
        actions()
      }
    }

    async function init() {
      pendingEdit = true
      const began = Date.now()
      try {
        const next = await openBridge(BRIDGE_METHODS[methodIndex], BRIDGE_PHASES[0])
        if (disposed) {
          next.dispose()
          return
        }
        console.log('[destructible-bridge-prepare] ' + JSON.stringify({ method: BRIDGE_METHODS[methodIndex].id, prepMs: Date.now() - began }))
        driver = next
        pendingEdit = false
        publish()
      } catch (error) {
        fail(error)
      }
    }

    function update(dt: number) {
      try {
        if (collisionCheck) {
          try {
            if (collisionCheck.next().done) collisionCheck = undefined
          } catch (error) {
            probes.dispose()
            collisionCheck = undefined
            console.log('[destructible-bridge-collider] ' + JSON.stringify({ method: BRIDGE_METHODS[methodIndex].id, pass: false, error: String(error) }))
          }
        }
        if (fallSeconds !== undefined) {
          fallSeconds += Math.min(dt, .05)
          const height = Math.max(.18, deckY + .16 - 5 * fallSeconds * fallSeconds)
          Transform.getMutable(markers[0]).position.y = height
          if (height === .18) fallSeconds = undefined
        }
        if (queuedModel) {
          if (queuedModel.index === 1) {
            approachSeconds += Math.min(dt, .05)
            const nextX = Math.min(BRIDGE_FOLLOWER[0], approachStart + 2 * approachSeconds)
            Transform.getMutable(markers[1]).position.x = nextX
            if (nextX < BRIDGE_FOLLOWER[0]) return
          }
          const loading = GltfContainerLoadingState.getOrNull(queuedModel.id)?.currentState
          if (loading !== LoadingState.FINISHED) {
            if (loading === LoadingState.FINISHED_WITH_ERROR || loading === LoadingState.NOT_FOUND || Date.now() > queuedModel.deadline) {
              engine.removeEntity(queuedModel.id)
              queuedModel = undefined
              throw new Error('Bridge collider asset did not load.')
            }
            return
          }
          const { id, index } = queuedModel
          queuedModel = undefined
          if (activeModel !== undefined) engine.removeEntity(activeModel)
          Transform.getMutable(id).position.y = deckY
          activeModel = id
          phaseIndex = index
          probes.dispose()
          collisionCheck = index <= 1 ? checkCollider(index) : undefined
          if (index === 0) {
            clear(markers)
            marker(BRIDGE_STANDING, '#ffd171')
            marker([approachStart, BRIDGE_FOLLOWER[1], BRIDGE_FOLLOWER[2]], '#f086b8')
            void init()
          } else {
            clear(lines)
            breakEvent = index === 1 ? observeBridgeBreak(stale!, geometryHoles(BRIDGE_PHASES[index], BRIDGE_METHODS[methodIndex].geometry)) : undefined
            if (breakEvent) fallSeconds = 0
            pendingEdit = true
          }
          return
        }
        // The physical edit and stale-step gate happen one tick before publishing new routes.
        if (pendingEdit && driver) {
          pendingEdit = false
          publish()
        }
      } catch (error) {
        fail(error)
      }
    }

    engine.addSystem(update)
    queue(0)
    return () => {
      disposed = true
      engine.removeSystem(update)
      driver?.dispose()
      probes.dispose()
      if (queuedModel) engine.removeEntity(queuedModel.id)
      if (activeModel !== undefined) engine.removeEntity(activeModel)
      clear(markers)
      clear(lines)
    }
  }
}
