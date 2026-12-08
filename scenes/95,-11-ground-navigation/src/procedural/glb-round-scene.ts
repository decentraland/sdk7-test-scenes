import { ColliderLayer, engine, GltfContainer, GltfContainerLoadingState, LoadingState,
  Material, MeshRenderer, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import templates from '../generated/procedural-glb'
import { initializeDetour } from '../navmesh/detour-runtime'
import { transformPosition, type Placement } from '../navmesh/surface-transform'
import type { Backend, Point } from '../navmesh/types'
import type { LiveRecipe, LiveRecipeAction, LiveRecipeResult } from '../recipes/types'
import { awaitSurface, createProbeWorld, requireCheck, until } from '../sdk-collision-probes'
import { segmentPose } from './drawing'
import { generateGlbRound, GLB_PHASES, GLB_SEEDS, glbModelPath, hasGlb, inScene, type GlbPhase } from './glb-round-layout'
import { checkGlbRound } from './glb-round-navigation'
import { createRouteFollower, distance } from './routes'

const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)
const npcPoint = ([x, y, z]: Point): Point => [x, y + .24, z]

export const glbRoundTest: LiveRecipe = {
  id: 'procedural-glb-buildings',
  label: 'Procedural GLB buildings',
  mount(report, setActions) {
    let backend: Backend = 'navcat'
    let seedIndex = 0
    let phase: GlbPhase = 0
    let round = generateGlbRound(GLB_SEEDS[seedIndex])
    let disposed = false
    let busy = false
    let root: Entity | undefined
    const models = new Map<(typeof round.instances)[number]['asset'], Entity>()
    const visuals: Entity[] = []
    const probes = createProbeWorld()
    let pending: Generator | undefined
    let following: { entity: Entity; follower: ReturnType<typeof createRouteFollower> }[] = []
    let result: LiveRecipeResult | undefined

    function clearVisuals() {
      following = []
      for (const entity of visuals.splice(0)) engine.removeEntity(entity)
    }

    function clearModels() {
      for (const [asset, entity] of models) {
        if (hasGlb(phase, asset)) engine.removeEntity(entity)
      }
      models.clear()
      if (root !== undefined) engine.removeEntity(root)
      root = undefined
    }

    function addPlaced(
      { translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }: Placement,
      parent = engine.RootEntity
    ) {
      const entity = engine.addEntity()
      Transform.create(entity, {
        parent,
        position: vec(translation),
        rotation: Quaternion.create(...rotation),
        scale: vec(scale)
      })
      return entity
    }

    function geometry(placement: Placement, color: string, sphere = false) {
      const entity = addPlaced(placement)
      visuals.push(entity)
      if (sphere) MeshRenderer.setSphere(entity)
      else MeshRenderer.setBox(entity)
      Material.setBasicMaterial(entity, { diffuseColor: Color4.fromHexString(color) })
      return entity
    }

    function actions(canAdvance: boolean) {
      const choices: LiveRecipeAction[] = [
        { label: backend === 'navcat' ? 'Use Detour' : 'Use navcat', run: () => {
          backend = backend === 'navcat' ? 'detour' : 'navcat'
          void start()
        } },
        { label: 'Next seed (' + GLB_SEEDS[seedIndex] + ' now)', run: () => {
          seedIndex = (seedIndex + 1) % GLB_SEEDS.length
          void start()
        } },
        !canAdvance || phase === 2 ? { label: 'Reset buildings', run: () => void start() } : {
          label: phase === 0 ? 'Remove wall and replan' : 'Remove ramp and replan',
          run: () => {
            busy = true
            const removed = phase === 0 ? 'wall' : 'ramp'
            phase = phase === 0 ? 1 : 2
            clearVisuals()
            engine.removeEntity(models.get(removed)!)
            setActions(undefined)
            pending = verifyAndRoute(Date.now())
          }
        }
      ]
      setActions(choices.map(({ label, run }) => ({ label, run: () => {
        if (!busy && !disposed) run()
      } })))
    }

    function drawRoute(points: Point[], color: string) {
      for (let i = 1; i < points.length; i++) {
        const pose = segmentPose(points[i - 1], points[i], .08)
        if (pose) geometry({
          translation: pose.position, scale: pose.scale,
          rotation: [pose.rotation.x, pose.rotation.y, pose.rotation.z, pose.rotation.w]
        }, color)
      }
      const metres = points.slice(1).reduce((total, point, i) => total + distance(points[i], point), 0)
      const entity = geometry({ translation: npcPoint(points[0]), scale: [.42, .42, .42] }, color, true)
      following.push({ entity, follower: createRouteFollower(points[0], {
        legs: [{ points, distance: metres }], distance: metres, portals: []
      }) })
    }

    function* verifyAndRoute(started: number) {
      yield
      for (const { asset } of round.instances) {
        if (!hasGlb(phase, asset)) continue
        yield* until(() => {
          const loading = GltfContainerLoadingState.getOrNull(models.get(asset)!)?.currentState
          requireCheck(loading !== LoadingState.NOT_FOUND && loading !== LoadingState.FINISHED_WITH_ERROR,
            'Explorer could not load ' + glbModelPath(asset))
          return loading === LoadingState.FINISHED
        }, 'Timed out loading ' + glbModelPath(asset), 600)
      }
      for (const { asset, placement, probe } of round.instances) {
        const position = inScene(round, transformPosition(probe, placement))
        yield* awaitSurface(probes, vec(position), models.get(asset)!, hasGlb(phase, asset))
      }
      const colliderReadyMs = Date.now() - started
      const { ground, upper, checks, passed, bakeMs, queryMs, readyMs } = checkGlbRound(round, phase, backend, templates)
      result = {
        status: passed ? 'pass' : 'fail',
        detail: backend + ' · seed ' + round.seed + ' · ' + GLB_PHASES[phase] + '\n' +
          (passed ? (phase === 0 ? 'Ground detour' : 'Ground shortcut') + (phase === 2 ? ' · upper deck cut off' : ' · upper deck reached') :
            'Failed: ' + Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name).join(', ')),
        metrics: { seed: round.seed, phase, colliderReadyMs, bakeMs, queryMs, readyMs }
      }
      if (!passed) return
      drawRoute(ground.points, '#ffd071')
      if (upper.status === 'complete') drawRoute(upper.points, '#62dff9')
      else geometry({ translation: npcPoint(inScene(round, round.upperStart)), scale: [.42, .42, .42] }, '#62dff9', true)
    }

    function publish() {
      if (!result) return
      report(result)
      console.log('[ground-procedural-glb] ' + JSON.stringify({ backend, ...result.metrics, status: result.status }))
      busy = false
      actions(result.status === 'pass')
      result = undefined
    }

    function fail(error: unknown) {
      pending = undefined
      if (disposed) return
      probes.dispose()
      clearVisuals()
      report({ status: 'fail', detail: String(error) })
      busy = false
      actions(false)
    }

    async function start() {
      busy = true
      setActions(undefined)
      clearVisuals()
      clearModels()
      result = undefined
      phase = 0
      round = generateGlbRound(GLB_SEEDS[seedIndex])
      try {
        if (backend === 'detour') await initializeDetour()
        if (disposed) return
        root = addPlaced(round.root)
        for (const { asset, placement } of round.instances) {
          const model = addPlaced(placement, root)
          GltfContainer.create(model, {
            src: glbModelPath(asset),
            visibleMeshesCollisionMask: ColliderLayer.CL_PHYSICS,
            invisibleMeshesCollisionMask: ColliderLayer.CL_NONE
          })
          models.set(asset, model)
        }
        pending = verifyAndRoute(Date.now())
      } catch (error) {
        fail(error)
      }
    }

    function tick(dt: number) {
      try {
        if (pending && !pending.next().done) return
        pending = undefined
        for (const { entity, follower } of following) {
          follower.step(Math.min(dt, .05))
          Transform.getMutable(entity).position = vec(npcPoint(follower.position))
        }
        if (following.every(({ follower }) => follower.complete)) publish()
      } catch (error) {
        fail(error)
      }
    }

    engine.addSystem(tick)
    void start()
    return () => {
      disposed = true
      engine.removeSystem(tick)
      probes.dispose()
      clearVisuals()
      clearModels()
    }
  }
}
