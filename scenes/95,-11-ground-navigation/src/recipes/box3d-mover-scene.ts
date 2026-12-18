import { Billboard, ColliderLayer, engine, Material, MeshCollider, MeshRenderer, TextShape, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import type { LiveRecipe } from './types'
import {
  createMoverComparison, laneFloor, moverBody, moverTickSeconds, type MoverComparison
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
      const entities: Entity[] = []
      const simulation = createMoverComparison(mode)
      let remaining = 0

      function entity(position: Vector3, scale = Vector3.One()) {
        const id = engine.addEntity()
        entities.push(id)
        Transform.create(id, { position, scale })
        return id
      }

      function box(position: Vector3, scale: Vector3, color: Color4) {
        const id = entity(position, scale)
        MeshRenderer.setBox(id)
        MeshCollider.setBox(id, ColliderLayer.CL_PHYSICS)
        Material.setBasicMaterial(id, { diffuseColor: color })
        return id
      }

      function obstaclePose(lane: typeof lanes[number], { min, max }: Frame['obstacle']) {
        return Vector3.create(lane.x + (min[0] + max[0]) / 2, floorY + (min[1] + max[1]) / 2,
          lane.z + (min[2] + max[2]) / 2)
      }

      const initialObstacle = simulation.frame().obstacle
      let drawnObstacle = initialObstacle
      const views = lanes.map(lane => {
        const { min, max } = laneFloor
        box(Vector3.create(lane.x + (min[0] + max[0]) / 2, floorY / 2, lane.z + (min[1] + max[1]) / 2),
          Vector3.create(max[0] - min[0], floorY, max[1] - min[1]), Color4.fromHexString('#36445e'))
        const plate = entity(Vector3.create(lane.x + 2, 2.05, lane.z - 0.55))
        TextShape.create(plate, { text: lane.label, fontSize: 2, textColor: lane.color })
        Billboard.create(plate)
        const actor = entity(Vector3.Zero(), Vector3.create(moverBody.radius * 2, moverBody.height, moverBody.radius * 2))
        MeshRenderer.setCylinder(actor)
        Material.setBasicMaterial(actor, { diffuseColor: lane.color })
        const obstacleSize = Vector3.create(initialObstacle.max[0] - initialObstacle.min[0],
          initialObstacle.max[1] - initialObstacle.min[1], initialObstacle.max[2] - initialObstacle.min[2])
        const obstacle = box(obstaclePose(lane, initialObstacle), obstacleSize, Color4.fromHexString('#af6173'))
        return { lane, actor, obstacle }
      })

      function draw(frame: Frame) {
        const poses = [frame.lab, frame.lean]
        for (const [index, { lane, actor, obstacle }] of views.entries()) {
          const [x, y, z] = poses[index]
          Transform.getMutable(actor).position = Vector3.create(lane.x + x, floorY + y + moverBody.height / 2, lane.z + z)
          if (drawnObstacle !== frame.obstacle) Transform.getMutable(obstacle).position = obstaclePose(lane, frame.obstacle)
        }
        drawnObstacle = frame.obstacle
      }

      function tick(dt: number) {
        let frame = simulation.frame()
        if (frame.done) return
        remaining += dt
        if (remaining < moverTickSeconds) return
        while (remaining >= moverTickSeconds && !frame.done) {
          remaining -= moverTickSeconds
          frame = simulation.advance()
        }
        draw(frame)
        if (!frame.done) return
        const safe = frame.maxOverlap <= 0.006 && frame.lean[0] <= frame.obstacle.min[0] - moverBody.radius + 0.006
        const compared = mode === 'wall-slide'
          ? frame.lean[2] - frame.lab[2] > 2
          : frame.lab[0] > 1 && frame.lab[0] <= frame.obstacle.min[0] - moverBody.radius && frame.lean[0] > 1
        report({
          status: safe && compared ? 'pass' : 'fail',
          detail: mode === 'wall-slide'
            ? `Lab rejected the blocked step at Z = ${frame.lab[2].toFixed(2)} m. Lean slid to Z = ${frame.lean[2].toFixed(2)} m.`
            : `Door closed mid-run. Lab stopped at ${frame.lab[0].toFixed(2)} m. Lean stopped at ${frame.lean[0].toFixed(2)} m after updating the collider.`,
          metrics: { labX: frame.lab[0], labZ: frame.lab[2], leanX: frame.lean[0], leanZ: frame.lean[2],
            maxOverlapMm: 1000 * frame.maxOverlap }
        })
      }

      draw(simulation.frame())
      engine.addSystem(tick)
      return () => {
        engine.removeSystem(tick)
        for (const id of entities) engine.removeEntity(id)
      }
    }
  }
}

export const box3dMoverRecipes = [
  comparisonRecipe('wall-slide', 'Box3D mover · wall slide'),
  comparisonRecipe('closing-door', 'Box3D mover · closing door')
]
