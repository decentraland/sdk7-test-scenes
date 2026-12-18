import {
  Billboard, ColliderLayer, engine, GltfContainer, GltfContainerLoadingState, LoadingState, Material, MeshCollider,
  MeshRenderer, TextShape, Transform, type Entity,
} from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { SCENARIOS, SLABS } from './layout'
import type { OpenNavigation, Point, PreparedMesh } from '../types'

export type TwoFloorResult = {
  status: 'pass' | 'fail'
  detail: string
  metrics?: Record<string, number>
}

export type TwoFloorLayout = {
  model: string
  start: Point
  goal: Point
  isolated: { start: Point; goal: Point }
}

type RouteMovement = {
  position(): Point
  advance(metres: number): 'moving' | 'arrived' | 'blocked'
}

export function mountTwoFloorExample(
  openNavigation: OpenNavigation,
  data: PreparedMesh,
  onResult?: (result: TwoFloorResult) => void,
  queries = 0,
  layout?: TwoFloorLayout,
  driveRoute?: (start: Point, path: readonly Point[]) => RouteMovement,
) {
  const entities: Entity[] = []
  let cancelled = false
  let model: Entity | undefined
  let waitForModel: (() => void) | undefined
  let movement: ((dt: number) => void) | undefined
  const names = { navcat: 'navcat', detour: 'Detour' }
  const { start, goal } = layout ?? SCENARIOS[0]
  const isolated = layout?.isolated ?? SCENARIOS[3]
  const floorColor = Color4.fromHexString('#697eac')
  const markerColor = Color4.fromHexString('#52dbc2')
  function entity(position: Vector3, scale = Vector3.One(), rotation = Quaternion.Identity()) {
    const id = engine.addEntity()
    entities.push(id)
    Transform.create(id, { position, scale, rotation })
    return id
  }
  function paint(id: Entity, color: Color4) {
    Material.setBasicMaterial(id, { diffuseColor: color })
  }
  if (layout) {
    model = entity(Vector3.Zero())
    GltfContainer.create(model, {
      src: layout.model,
      visibleMeshesCollisionMask: ColliderLayer.CL_NONE,
      invisibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS,
    })
  }
  for (const slab of layout ? [] : SLABS) {
    const dy = slab.farY - slab.nearY
    const dz = slab.maxZ - slab.minZ
    const angle = Math.atan2(dy, dz)
    const id = entity(
      Vector3.create(
        (slab.minX + slab.maxX) / 2,
        (slab.nearY + slab.farY) / 2 - Math.cos(angle) * .08,
        (slab.minZ + slab.maxZ) / 2 + Math.sin(angle) * .08,
      ),
      Vector3.create(slab.maxX - slab.minX, .16, Math.hypot(dy, dz)),
      Quaternion.fromEulerDegrees(-angle * 180 / Math.PI, 0, 0),
    )
    MeshRenderer.setBox(id)
    if (slab.kind !== 'floor') MeshCollider.setBox(id, ColliderLayer.CL_PHYSICS)
    paint(id, floorColor)
  }
  const npc = entity(Vector3.create(start[0], start[1] + .25, start[2]), Vector3.create(.5, .5, .5))
  MeshRenderer.setSphere(npc)
  paint(npc, Color4.Yellow())
  const marker = entity(Vector3.create(goal[0], goal[1] + .15, goal[2]), Vector3.create(.45, .3, .45))
  MeshRenderer.setBox(marker)
  paint(marker, markerColor)
  const label = entity(layout ? Vector3.create(start[0], start[1] + 2.2, start[2]) : Vector3.create(8, 2.2, 3))
  TextShape.create(label, { text: names[data.backend] + (layout ? ' · Loading GLB' : ' · Opening prepared mesh'), fontSize: 2 })
  Billboard.create(label)

  function finish(result: TwoFloorResult) {
    TextShape.getMutable(label).text = names[data.backend] + ' · ' + result.status.toUpperCase() + '\n' + result.detail
    console.log('[navmesh-two-floors] ' + JSON.stringify({ backend: data.backend, ...result }))
    onResult?.(result)
  }

  async function run() {
    const opened = Date.now()
    const navigator = await openNavigation(data)
    const openMs = Date.now() - opened
    let points: Vector3[]
    let driver: RouteMovement | undefined
    let queryBatchMs: number
    try {
      if (cancelled) return
      const route = navigator.route(start, goal)
      const end = route.points[route.points.length - 1]
      if (route.status !== 'complete' || !end || Math.abs(end[1] - goal[1]) > .35 ||
          navigator.route(isolated.start, isolated.goal).status !== 'unreachable') {
        throw new Error('Expected an upper-floor route and rejection of the isolated platform.')
      }
      const queryStarted = Date.now()
      for (let i = 0; i < queries; i++) navigator.route(start, goal)
      queryBatchMs = Date.now() - queryStarted
      points = route.points.map(([x, y, z]) => Vector3.create(x, y + .25, z))
      driver = driveRoute?.(start, route.points)
    } finally {
      navigator.dispose()
    }
    TextShape.getMutable(label).text = names[data.backend] + ' · Following the upper-floor route'
    let waypoint = 0
    function arrived(finalY: number) {
      finish({
        status: 'pass',
        detail: 'Reached upper floor. Isolated platform rejected.\nOpen ' + openMs + ' ms' +
          (queries ? ' · ' + queries + ' queries in ' + queryBatchMs + ' ms' : ''),
        metrics: { openMs, queryBatchMs, queries, finalY }
      })
    }

    function stop() {
      if (movement) engine.removeSystem(movement)
      movement = undefined
    }

    movement = (dt: number) => {
      const transform = Transform.getMutable(npc)
      let budget = 3 * Math.min(.1, Math.max(0, dt))
      if (driver) {
        const status = driver.advance(budget)
        const [x, y, z] = driver.position()
        transform.position = Vector3.create(x, y + .25, z)
        if (status === 'moving') return
        stop()
        if (status === 'arrived' && Math.hypot(x - goal[0], y - goal[1], z - goal[2]) <= .15) arrived(y)
        else finish({ status: 'fail', detail: 'Movement stopped before the upper-floor goal.' })
        return
      }
      while (waypoint < points.length && budget > 0) {
        const target = points[waypoint]
        const distance = Vector3.distance(transform.position, target)
        if (distance > budget) {
          transform.position = Vector3.lerp(transform.position, target, budget / distance)
          break
        }
        transform.position = target
        budget -= distance
        waypoint++
      }
      if (waypoint === points.length) {
        stop()
        arrived(transform.position.y - .25)
      }
    }
    engine.addSystem(movement)
  }

  function begin() {
    TextShape.getMutable(label).text = names[data.backend] + ' · Opening prepared mesh'
    void run().catch((error: unknown) => {
      if (!cancelled) finish({ status: 'fail', detail: String(error) })
    })
  }
  if (model === undefined) begin()
  else {
    const glb = model
    const deadline = Date.now() + 15_000
    function checkModel() {
      const state = GltfContainerLoadingState.getOrNull(glb)?.currentState
      const failed = state === LoadingState.NOT_FOUND || state === LoadingState.FINISHED_WITH_ERROR || Date.now() >= deadline
      if (state !== LoadingState.FINISHED && !failed) return
      engine.removeSystem(checkModel)
      waitForModel = undefined
      if (state === LoadingState.FINISHED) begin()
      else finish({ status: 'fail', detail: 'Could not load GLB: ' + GltfContainer.get(glb).src })
    }
    waitForModel = checkModel
    engine.addSystem(checkModel)
  }
  return () => {
    cancelled = true
    if (waitForModel) engine.removeSystem(waitForModel)
    if (movement) engine.removeSystem(movement)
    for (const id of entities) engine.removeEntity(id)
  }
}
