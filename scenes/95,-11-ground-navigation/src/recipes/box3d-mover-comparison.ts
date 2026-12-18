import { createCharacterMover, type StaticBox, type Vec3 } from '../character-mover/index'
import { canSweep, type Blockout } from './authoritative-navigation/movement'

export const moverBody = { radius: 0.3, height: 1.6 }
export const moverTickSeconds = 1 / 30
export const moverComparisonTicks = 60
export const doorClosesAt = 18
export const laneFloor = { min: [-0.5, -0.75], max: [5, 5], y: 0 } as const
export type MoverComparison = 'wall-slide' | 'closing-door'

const start: Vec3 = [0, 0, 0]
const wall: StaticBox = { min: [2, 0, -0.25], max: [2.2, 1.8, 4.8] }
const openDoor: StaticBox = { min: [2.5, 0, 0.75], max: [2.7, 1.8, 1.95] }
const closedDoor: StaticBox = { min: [2.5, 0, -0.6], max: [2.7, 1.8, 0.6] }
const layout: Blockout = { floor: laneFloor, boxes: [], settings: moverBody }

export function authoredObstacle(mode: MoverComparison, tick: number) {
  return mode === 'wall-slide' ? wall : tick < doorClosesAt ? openDoor : closedDoor
}

type ObstacleSnapshots = { lab: StaticBox | undefined; lean: StaticBox | undefined }

export function createMoverComparison(mode: MoverComparison) {
  const delta: Vec3 = mode === 'wall-slide' ? [0.07, 0, 0.07] : [0.07, 0, 0]
  const mover = createCharacterMover(moverBody, [])
  let obstacle: StaticBox | undefined = authoredObstacle(mode, 0)
  let tick = 0
  let lab = start
  let lean = start
  let maxOverlap = 0

  function frame() {
    return { tick, obstacle, lab, lean, maxOverlap, done: tick === moverComparisonTicks }
  }

  function advance({ lab: labObstacle, lean: leanObstacle }: ObstacleSnapshots) {
    if (tick === moverComparisonTicks) return frame()
    obstacle = leanObstacle
    mover.setMovingColliders(leanObstacle ? [leanObstacle] : [])
    const target: Vec3 = [lab[0] + delta[0], lab[1], lab[2] + delta[2]]
    if (canSweep(layout, labObstacle ? [labObstacle] : [], lab, target)) lab = target
    const moved = mover.move(lean, delta)
    lean = moved.position
    maxOverlap = Math.max(maxOverlap, moved.maxResidualOverlap)
    tick++
    return frame()
  }

  return { frame, advance }
}
