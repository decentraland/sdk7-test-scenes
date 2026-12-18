import { ColliderLayer, engine, Material, MeshCollider, MeshRenderer, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { readSdkBoxCollider } from '../character-mover/sdk-box-collider'
import { createProbeWorld, fromAbove } from '../sdk-collision-probes'
import type { Point } from '../navmesh/types'
import type { LiveRecipe } from '../recipes/types'
import { BRIDGE_METHODS, geometryHoles, openBridge } from './destructible-bridge'
import { BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_PROFILES, BRIDGE_RADIUS, containsXZ, type Hole } from './destructible-layout'
import { segmentPose } from './drawing'
import { bridgeFloorProbe, createRandomBridge, MAX_RANDOM_BRIDGE_HOLES, runtimeBridgeRectangles, safeRandomBridgeRoute, type BridgeDamage } from './random-bridge'

const deckY = 1.65
const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)
const overDeck = ([x, y, z]: Point): Point => [x, y + deckY, z]
const nextSeed = () => Math.floor(Math.random() * 0x100000000)
const palette = ['#7de8f7', '#ffa859'].map(Color4.fromHexString)

export const randomBridgeTest: LiveRecipe = {
  id: 'random-bridge-damage',
  label: 'Random bridge damage',
  mount(report, setActions) {
    const floor = new Map<string, Entity>()
    const lines: Entity[] = []
    const probes = createProbeWorld()
    const material = Color4.fromHexString('#526e83')
    let caseState = createRandomBridge(nextSeed())
    let methodIndex = 0
    let nav: Awaited<ReturnType<typeof openBridge>> | undefined
    let busy = false
    let disposed = false
    let exhausted = false
    let revision = 0
    let runNumber = 0
    let pending: { operation: 'break' | 'repair'; damage: BridgeDamage } | undefined
    let check: Generator | undefined

    function clearLines() {
      for (const id of lines.splice(0)) engine.removeEntity(id)
    }

    function drawFloor(holes: readonly Hole[]) {
      const next = new Set<string>()
      for (const rect of runtimeBridgeRectangles(holes)) {
        const key = rect.join(',')
        next.add(key)
        if (floor.has(key)) continue
        const [x0, z0, x1, z1] = rect
        const id = engine.addEntity()
        Transform.create(id, {
          position: Vector3.create((x0 + x1) / 2, deckY - .06, (z0 + z1) / 2),
          scale: Vector3.create(x1 - x0, .12, z1 - z0)
        })
        MeshRenderer.setBox(id)
        MeshCollider.setBox(id, ColliderLayer.CL_PHYSICS)
        Material.setBasicMaterial(id, { diffuseColor: material })
        floor.set(key, id)
      }
      for (const [key, id] of floor) {
        if (next.has(key)) continue
        engine.removeEntity(id)
        floor.delete(key)
      }
    }

    function drawPath(points: readonly Point[], profile: number) {
      for (let i = 1; i < points.length; i++) {
        const pose = segmentPose(overDeck(points[i - 1]), overDeck(points[i]), .07 + profile * .06)
        if (!pose) continue
        const id = engine.addEntity()
        lines.push(id)
        Transform.create(id, { position: vec(pose.position), rotation: pose.rotation, scale: vec(pose.scale) })
        MeshRenderer.setBox(id)
        Material.setBasicMaterial(id, { diffuseColor: palette[profile] })
      }
    }

    function actions() {
      if (disposed || busy) return
      setActions([
        { label: BRIDGE_METHODS[methodIndex].label, run: () => {
          if (busy || disposed) return
          methodIndex = (methodIndex + 1) % BRIDGE_METHODS.length
          void start(caseState.seed)
        } },
        ...(nav && !exhausted && caseState.count < MAX_RANDOM_BRIDGE_HOLES ? [{ label: 'Drop a random hole', run: () => edit('break') }] : []),
        ...(nav && caseState.count ? [{ label: 'Repair last hole', run: () => edit('repair') }] : []),
        { label: 'Replay seed', run: () => { void start(caseState.seed) } },
        { label: 'New seed', run: () => { void start(nextSeed()) } }
      ])
    }

    function* verify(damage: BridgeDamage, holes: readonly Hole[], publish: () => void) {
      const [x, , z] = damage.center
      const expected = !holes.some((hole) => containsXZ(hole, [x, z]))
      const area = ([x0, z0, x1, z1]: readonly number[]) => (x1 - x0) * (z1 - z0)
      const control = runtimeBridgeRectangles(holes).sort((a, b) => area(b) - area(a))[0]
      const checks: { point: Point; solid: boolean }[] = [{ point: damage.center, solid: expected }]
      if (control) checks.push({ point: [(control[0] + control[2]) / 2, 0, (control[1] + control[3]) / 2], solid: true })
      const colliders = Array.from(floor.values(), entity => readSdkBoxCollider(entity, [0, deckY, 0]))
        .filter(collider => collider !== undefined)
      const hasFloor = bridgeFloorProbe(colliders)
      for (const { point, solid } of checks) {
        if (hasFloor(point) !== solid) {
          throw new Error('Box3D support did not match the edited SDK floor at ' + point.join(', '))
        }
        let matched = false
        for (let attempt = 0; attempt < 10 && !matched; attempt++) {
          const sample = yield* probes.cast(fromAbove(vec(overDeck(point)), .35), Vector3.Down(), .6)
          matched = sample.hits.some(({ position }) => position && Math.abs(position.y - deckY) < .04) === solid
        }
        if (!matched) throw new Error('Random bridge collider check did not match support at ' + point.join(', '))
      }
      console.log('[random-bridge-collider] ' + JSON.stringify({
        method: BRIDGE_METHODS[methodIndex].id, seed: caseState.seed, run: runNumber, revision, expected,
        solidControl: !!control, pass: true
      }))
      publish()
    }

    function renderResult(operation: 'start' | 'break' | 'repair', navMs: number, damage?: BridgeDamage) {
      if (!nav) return
      const method = BRIDGE_METHODS[methodIndex]
      const holes = geometryHoles(caseState, method.geometry)
      const before = Date.now()
      const routes = BRIDGE_PROFILES.map((profile) => safeRandomBridgeRoute(() => nav!.route(profile, BRIDGE_FROM, BRIDGE_GOAL),
        BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_RADIUS[profile], holes))
      const routeCheckMs = Date.now() - before
      function publish() {
        clearLines()
        routes.forEach(({ points }, index) => drawPath(points, index))
        const outcome = routes.map(({ outcome }, i) => BRIDGE_PROFILES[i] + ' ' + outcome).join(' / ')
        report({
          status: 'pass',
          detail: 'Seed ' + caseState.seed + ' · ' + caseState.count + ' holes\n' + outcome,
          metrics: { seed: caseState.seed, run: runNumber, holes: caseState.count, revision, navMs, routeCheckMs }
        })
        console.log('[random-bridge-damage] ' + JSON.stringify({
          method: method.id, seed: caseState.seed, run: runNumber, revision, operation, patch: damage?.bounds, holes: caseState.count,
          outcomes: routes.map(({ outcome }) => outcome), navMs, routeCheckMs
        }))
        busy = false
        actions()
      }
      if (damage) check = verify(damage, holes, publish)
      else publish()
    }

    function fail(error: unknown) {
      if (disposed) return
      nav?.dispose()
      nav = undefined
      pending = undefined
      check = undefined
      probes.dispose()
      clearLines()
      busy = false
      report({ status: 'fail', detail: String(error) })
      actions()
    }

    async function start(seed: number) {
      if (busy || disposed) return
      busy = true
      setActions(undefined)
      clearLines()
      check = undefined
      probes.dispose()
      nav?.dispose()
      nav = undefined
      caseState = createRandomBridge(seed)
      runNumber++
      revision = 0
      exhausted = false
      try {
        drawFloor([])
        const began = Date.now()
        const next = await openBridge(BRIDGE_METHODS[methodIndex], caseState)
        if (disposed) { next.dispose(); return }
        nav = next
        renderResult('start', Date.now() - began)
      } catch (error) {
        fail(error)
      }
    }

    function edit(operation: 'break' | 'repair') {
      if (busy || disposed || !nav) return
      const damage = operation === 'break' ? caseState.breakNext() : caseState.repairLast()
      if (!damage) {
        exhausted = operation === 'break'
        if (exhausted) report({ status: 'pass', detail: 'No supported blast centre sampled. Repair a hole or use a new seed.' })
        actions()
        return
      }
      exhausted = false
      busy = true
      setActions(undefined)
      check = undefined
      probes.dispose()
      clearLines()
      try {
        // Retire the previous route before publishing changed physical support.
        drawFloor(geometryHoles(caseState, BRIDGE_METHODS[methodIndex].geometry))
        pending = { operation, damage }
      } catch (error) {
        fail(error)
      }
    }

    function update() {
      try {
        if (check && check.next().done) check = undefined
        if (pending && nav) {
          const edit = pending
          pending = undefined
          revision++
          const before = Date.now()
          nav.update(caseState)
          renderResult(edit.operation, Date.now() - before, edit.damage)
        }
      } catch (error) {
        fail(error)
      }
    }

    engine.addSystem(update)
    void start(caseState.seed)
    return () => {
      disposed = true
      engine.removeSystem(update)
      nav?.dispose()
      probes.dispose()
      clearLines()
      for (const id of floor.values()) engine.removeEntity(id)
    }
  }
}
