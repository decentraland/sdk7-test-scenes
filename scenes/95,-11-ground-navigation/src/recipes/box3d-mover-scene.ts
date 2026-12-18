import { Billboard, engine, Material, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { readSdkBoxCollider } from '../character-mover/sdk-box-collider'
import { awaitHorizontalBoxRay, createProbeWorld, requireCheck } from '../sdk-collision-probes'
import type { LiveRecipe } from './types'
import {
  authoredObstacle, createMoverComparison, doorClosesAt, laneFloor, moverBody, moverTickSeconds, type MoverComparison
} from './box3d-mover-comparison'

type Frame = ReturnType<ReturnType<typeof createMoverComparison>['frame']>
const lanes = [
  { x: 2.8, z: 8, label: 'Lab sweep', color: Color4.fromHexString('#f0b25f') },
  { x: 9, z: 8, label: 'Lean mover', color: Color4.fromHexString('#65d5ed') }
] as const
const floorY = 0.08

function comparisonRecipe(mode: MoverComparison, label: string): LiveRecipe {
  return {
    id: `box3d-mover-${mode}`,
    label,
    mount(report) {
      const world = createProbeWorld()
      const simulation = createMoverComparison(mode)
      let remaining = 0
      let physicsCheck: Generator<void, void, unknown> | undefined
      let finished = false

      function obstaclePose(lane: typeof lanes[number], { min, max }: ReturnType<typeof authoredObstacle>) {
        return Vector3.create(lane.x + (min[0] + max[0]) / 2, floorY + (min[1] + max[1]) / 2,
          lane.z + (min[2] + max[2]) / 2)
      }

      const initialObstacle = authoredObstacle(mode, 0)
      const views = lanes.map(lane => {
        const { min, max } = laneFloor
        world.box(Vector3.create(lane.x + (min[0] + max[0]) / 2, floorY / 2, lane.z + (min[1] + max[1]) / 2),
          Vector3.create(max[0] - min[0], floorY, max[1] - min[1]), Color4.fromHexString('#36445e'))
        const plate = world.entity(Vector3.create(lane.x + 2, 2.05, lane.z - 0.55))
        TextShape.create(plate, { text: lane.label, fontSize: 2, textColor: lane.color })
        Billboard.create(plate)
        const actor = world.entity(Vector3.Zero(), undefined, undefined,
          Vector3.create(moverBody.radius * 2, moverBody.height, moverBody.radius * 2))
        MeshRenderer.setCylinder(actor)
        Material.setBasicMaterial(actor, { diffuseColor: lane.color })
        const obstacleSize = Vector3.create(initialObstacle.max[0] - initialObstacle.min[0],
          initialObstacle.max[1] - initialObstacle.min[1], initialObstacle.max[2] - initialObstacle.min[2])
        const obstacle = world.box(obstaclePose(lane, initialObstacle), obstacleSize, Color4.fromHexString('#af6173'))
        return { lane, actor, obstacle }
      })

      function draw(frame: Frame) {
        const poses = [frame.lab, frame.lean]
        for (const [index, { lane, actor }] of views.entries()) {
          const [x, y, z] = poses[index]
          Transform.getMutable(actor).position = Vector3.create(lane.x + x, floorY + y + moverBody.height / 2, lane.z + z)
        }
      }

      function readObstacle({ lane, obstacle }: typeof views[number]) {
        return readSdkBoxCollider(obstacle, [lane.x, floorY, lane.z])
      }

      function* verifyAndReport(frame: Frame) {
        const expected = authoredObstacle(mode, frame.tick)
        requireCheck(frame.obstacle && frame.maxOverlap <= 0.006 && frame.lean[0] <= expected.min[0] - moverBody.radius + 0.006,
          'Lean must stop before the SDK obstacle without excessive overlap')
        if (mode === 'closing-door') {
          for (const view of views) {
            const pose = readObstacle(view)
            requireCheck(pose && Math.abs(pose.min[2] - expected.min[2]) < 0.01, 'SDK door did not reach its closed pose')
            yield* awaitHorizontalBoxRay(world, Vector3.create(view.lane.x, floorY + 0.9, view.lane.z), 3,
              view.obstacle, view.lane.x + pose.min[0])
          }
        }
        const compared = mode === 'wall-slide'
          ? frame.lean[2] - frame.lab[2] > 2
          : frame.lab[0] > 1 && frame.lab[0] <= expected.min[0] - moverBody.radius && frame.lean[0] > 1
        report({
          status: compared ? 'pass' : 'fail',
          detail: mode === 'wall-slide'
            ? `Lab rejected the blocked step at Z = ${frame.lab[2].toFixed(2)} m. Lean slid to Z = ${frame.lean[2].toFixed(2)} m.`
            : `Door closed mid-run. Lab stopped at ${frame.lab[0].toFixed(2)} m. Lean stopped at ${frame.lean[0].toFixed(2)} m with the updated collider.`,
          metrics: { labX: frame.lab[0], labZ: frame.lab[2], leanX: frame.lean[0], leanZ: frame.lean[2],
            maxOverlapMm: 1000 * frame.maxOverlap }
        })
      }

      function tick(dt: number) {
        if (finished) return
        try {
          if (physicsCheck) {
            finished = physicsCheck.next().done === true
            return
          }
          let frame = simulation.frame()
          remaining += dt
          if (remaining < moverTickSeconds) return
          while (remaining >= moverTickSeconds && !frame.done) {
            remaining -= moverTickSeconds
            if (mode === 'closing-door' && frame.tick === doorClosesAt) {
              for (const { lane, obstacle } of views) {
                Transform.getMutable(obstacle).position = obstaclePose(lane, authoredObstacle(mode, frame.tick))
              }
            }
            frame = simulation.advance({ lab: readObstacle(views[0]), lean: readObstacle(views[1]) })
          }
          draw(frame)
          if (frame.done) physicsCheck = verifyAndReport(frame)
        } catch (error) {
          finished = true
          report({ status: 'fail', detail: String(error) })
        }
      }

      draw(simulation.frame())
      engine.addSystem(tick)
      return () => {
        engine.removeSystem(tick)
        world.dispose()
      }
    }
  }
}

export const box3dMoverRecipes = [
  comparisonRecipe('wall-slide', 'Box3D mover · wall slide'),
  comparisonRecipe('closing-door', 'Box3D mover · closing door')
]
