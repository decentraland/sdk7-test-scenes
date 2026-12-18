import { engine, MeshRenderer, Transform } from '@dcl/sdk/ecs'
import type { Entity } from '@dcl/sdk/ecs'
import { compareStep, distance, fixtures } from './fixtures.js'
import { createCharacterMover } from './index.js'
import { startRoundProbe } from './sdk-round-probe.js'
import type { StaticBox, Vec3 } from './index.js'

const marker = '[box3d-lean-ts]'
const log = (result: object) => console.log(`${marker} ${JSON.stringify(result)}`)

export function main() {
  let caseIndex = 0
  let stepIndex = 0
  let commands = 0
  let elapsed = 0
  let fixture = fixtures[0]
  let mover = createCharacterMover(fixture.body, fixture.boxes)
  let position = fixture.start
  let boxes = createBoxMeshes(fixture.boxes)
  let maxPositionErrorM = 0
  let maxFirstCastErrorM = 0
  let maxResidualOverlapM = 0
  const markerEntity = engine.addEntity()
  MeshRenderer.setCylinder(markerEntity)
  const scale = { x: 2 * fixture.body.radius, y: fixture.body.height, z: 2 * fixture.body.radius }
  Transform.create(markerEntity, { position: renderPosition(position, fixture.body.height), scale })

  function tick(dt: number) {
    elapsed += dt
    if (elapsed < 0.18) return
    elapsed = 0
    try {
      // Check the pose retained by SDK7 after the previous engine update.
      const observed = Transform.get(markerEntity).position
      const expected = renderPosition(position, fixture.body.height)
      if (distance([observed.x, observed.y, observed.z], [expected.x, expected.y, expected.z]) > 1e-5) {
        throw new Error('SDK7 Transform did not retain the mover position')
      }
      if (stepIndex === fixture.desired.length) {
        log({ id: fixture.id, status: 'pass', position, maxPositionErrorM, maxFirstCastErrorM, maxResidualOverlapM,
          entity: markerEntity, transform: { x: observed.x, y: observed.y, z: observed.z } })
        caseIndex++
        if (caseIndex === fixtures.length) {
          engine.removeSystem(tick)
          for (const entity of boxes) engine.removeEntity(entity)
          engine.removeEntity(markerEntity)
          startRoundProbe(log, roundCases => log({ id: 'done', status: 'pass', cases: caseIndex, commands, roundCases }))
          return
        }
        for (const entity of boxes) engine.removeEntity(entity)
        fixture = fixtures[caseIndex]
        boxes = createBoxMeshes(fixture.boxes)
        mover = createCharacterMover(fixture.body, fixture.boxes)
        position = fixture.start
        stepIndex = 0
        maxPositionErrorM = 0
        maxFirstCastErrorM = 0
        maxResidualOverlapM = 0
      }
      const step = mover.move(position, fixture.desired[stepIndex])
      const checked = compareStep(fixture, stepIndex, step)
      maxPositionErrorM = Math.max(maxPositionErrorM, checked.positionErrorM)
      maxFirstCastErrorM = Math.max(maxFirstCastErrorM, checked.firstCastErrorM)
      maxResidualOverlapM = Math.max(maxResidualOverlapM, checked.residualOverlapM)
      position = step.position
      Transform.getMutable(markerEntity).position = renderPosition(position, fixture.body.height)
      stepIndex++
      commands++
    } catch (error) {
      log({ id: fixture.id, status: 'fail', detail: String(error) })
      engine.removeSystem(tick)
    }
  }
  engine.addSystem(tick)
}

function renderPosition([x, y, z]: Vec3, height: number) {
  return { x: x + 8, y: y + height / 2 + 0.03, z: z + 8 }
}

function createBoxMeshes(boxes: readonly StaticBox[]): Entity[] {
  return boxes.map(({ min, max, yaw = 0 }) => {
    const entity = engine.addEntity()
    const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
    Transform.create(entity, {
      position: renderPosition(center, 0),
      scale: { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] },
      rotation: { x: 0, y: -Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
    })
    MeshRenderer.setBox(entity)
    return entity
  })
}
