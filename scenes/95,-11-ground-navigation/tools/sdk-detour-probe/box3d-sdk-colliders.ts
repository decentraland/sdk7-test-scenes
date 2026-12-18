import { engine, Transform } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { createCharacterMover } from '../../src/character-mover/index'
import { readSdkBoxCollider } from '../../src/character-mover/sdk-box-collider'
import { moverBody } from '../../src/recipes/box3d-mover-comparison'
import { box3dMoverRecipes } from '../../src/recipes/box3d-mover-scene'
import { awaitHorizontalBoxRay, createProbeWorld, requireCheck } from '../../src/sdk-collision-probes'

const marker = '[box3d-sdk-colliders]'

export function runBox3dSdkColliderProbe() {
  const world = createProbeWorld()
  const door = world.box(Vector3.create(8, 0.9, 9.35), Vector3.create(0.2, 1.8, 1.2), Color4.Blue())
  const mover = createCharacterMover(moverBody, [])
  const run = verify()
  let phase = 'open'

  function report(id: string, status: 'pass' | 'fail', detail: string, x?: number) {
    console.log(`${marker} ${JSON.stringify({ id, status, detail, x })}`)
  }

  function move() {
    const box = readSdkBoxCollider(door, [7, 0, 8])
    mover.setMovingColliders(box ? [box] : [])
    return mover.move([0, 0, 0], [2, 0, 0]).position[0]
  }

  function* verify() {
    const ray = Vector3.create(7, 0.9, 8)
    const openRay = Vector3.create(7, 0.9, 9.35)
    yield* awaitHorizontalBoxRay(world, openRay, 2, door, 7.9)
    yield* awaitHorizontalBoxRay(world, ray, 2, door)
    const openX = move()
    requireCheck(Math.abs(openX - 2) < 0.001, 'Open SDK door blocked the mover')
    report('open', 'pass', 'Open SDK box is off the lane in both queries', openX)

    phase = 'closed'
    Transform.getMutable(door).position = Vector3.create(8, 0.9, 8)
    const closedX = move()
    requireCheck(Math.abs(closedX - 0.605) < 0.001, 'Mover did not read the closed Transform before its next step')
    const excludeDoor = { excludeId: door }
    requireCheck(!mover.cast([0, 0, 0], [2, 0, 0], excludeDoor), 'SDK entity ID did not filter the cast')
    requireCheck(Math.abs(mover.move([0, 0, 0], [2, 0, 0], excludeDoor).position[0] - 2) < 0.001,
      'SDK entity ID did not filter the move')
    requireCheck(mover.overlap([1, 0, 0])[0]?.collider.id === door && mover.overlap([1, 0, 0], excludeDoor).length === 0,
      'SDK entity ID was lost in overlap')
    yield* awaitHorizontalBoxRay(world, ray, 2, door, 7.9)
    report('closed', 'pass', 'Closing Transform blocks the mover and the entity ID can exclude the collider', closedX)

    phase = 'reopened'
    Transform.getMutable(door).position = Vector3.create(8, 0.9, 9.35)
    const reopenedX = move()
    requireCheck(Math.abs(reopenedX - 2) < 0.001, 'Old closed snapshot still blocks the reopened door')
    yield* awaitHorizontalBoxRay(world, openRay, 2, door, 7.9)
    yield* awaitHorizontalBoxRay(world, ray, 2, door)
    report('reopened', 'pass', 'Reopening restores the lane without recreating the mover', reopenedX)

    phase = 'removed'
    Transform.getMutable(door).position = Vector3.create(8, 0.9, 8)
    requireCheck(Math.abs(move() - 0.605) < 0.001, 'Door must block before removal')
    yield* awaitHorizontalBoxRay(world, ray, 2, door, 7.9)
    world.remove(door)
    const removedX = move()
    requireCheck(Math.abs(removedX - 2) < 0.001, 'Removed SDK entity left a phantom blocker')
    yield* awaitHorizontalBoxRay(world, ray, 2, door)
    report('removed', 'pass', 'Removing a closed door clears the mover and Explorer ray', removedX)
  }

  function tick() {
    try {
      if (!run.next().done) return
      engine.removeSystem(tick)
      world.dispose()
      const recipe = box3dMoverRecipes.find(({ id }) => id === 'box3d-mover-closing-door')
      requireCheck(recipe, 'Closing-door menu recipe disappeared')
      const stop = recipe.mount(result => {
        report('closing-door-recipe', result.status, result.detail)
        stop()
      }, () => {})
    } catch (error) {
      engine.removeSystem(tick)
      world.dispose()
      report(phase, 'fail', String(error))
    }
  }

  engine.addSystem(tick)
}
