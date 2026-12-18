import { createCharacterMover, type Capsule, type MoveResult, type StaticCollider, type Vec3 } from '../index.js'
import { boxFixtures, checkBoxFinish, contactAllowance } from './box-fixtures.js'
import { checkRoundFixture, roundCollider, roundFixtures } from './round-fixtures.js'

type MoverExample = {
  id: string
  title: string
  body: Capsule
  start: Vec3
  obstacles: readonly StaticCollider[]
  desired: readonly Vec3[]
  checkFinish: (result: MoveResult) => void
}

export const moverExamples: readonly MoverExample[] = [
  ...boxFixtures.map((fixture): MoverExample => ({
    id: fixture.id,
    title: fixture.id.replace(/-/g, ' '),
    body: fixture.body,
    start: fixture.start,
    obstacles: fixture.boxes,
    desired: fixture.desired,
    checkFinish: result => checkBoxFinish(fixture, result.position)
  })),
  ...roundFixtures.map((fixture): MoverExample => ({
    id: fixture.id,
    title: fixture.id.slice('Mover'.length).replace(/([a-z])([A-Z])/g, '$1 $2'),
    body: { height: fixture.moverHeight, radius: fixture.moverRadius },
    start: fixture.feet,
    obstacles: [roundCollider(fixture)],
    desired: [[0, 0, 0]],
    checkFinish: result => { checkRoundFixture(fixture, result) }
  }))
]

export function createMoverExample(example: MoverExample) {
  const mover = createCharacterMover(example.body, example.obstacles)
  let position = example.start
  let command = 0
  let maxOverlap = 0

  function frame() {
    return { position, maxOverlap, done: command === example.desired.length }
  }

  function advance() {
    if (frame().done) return frame()
    const result = mover.move(position, example.desired[command])
    if (!result.position.every(Number.isFinite) || !(result.maxResidualOverlap <= contactAllowance + 1e-6)) {
      throw new Error(`${example.id}: invalid move with ${result.maxResidualOverlap} m residual overlap`)
    }
    position = result.position
    maxOverlap = Math.max(maxOverlap, result.maxResidualOverlap)
    command++
    if (command === example.desired.length) example.checkFinish(result)
    return frame()
  }

  return { frame, advance }
}
