import { createCharacterMover, type Capsule, type ColliderId, type MoveResult,
  type StaticCapsule, type StaticCollider, type Vec3 } from '../character-mover/index'

export type NpcContactActor = { id: ColliderId; position: Vec3 }

export type NpcContactStep = MoveResult & {
  id: ColliderId
  accepted: boolean
  blocked: boolean
}

const zero: Vec3 = [0, 0, 0]
const contactAllowance = 0.006

function compareId(a: ColliderId, b: ColliderId): number {
  if (typeof a === 'number') return typeof b === 'number' ? a - b : -1
  if (typeof b === 'number') return 1
  return a < b ? -1 : a > b ? 1 : 0
}

/** Fixed roster of same-size NPCs. Update numeric IDs first, then string IDs, in ascending order. */
export function createNpcContactTick({ radius, height }: Capsule, staticColliders: readonly StaticCollider[],
  actors: readonly NpcContactActor[]) {
  const mover = createCharacterMover({ radius, height }, staticColliders)
  const ordered = [...actors].sort((a, b) => compareId(a.id, b.id))
  const staticIds = new Set(staticColliders.map(collider => collider.id))
  let positions = new Map<ColliderId, Vec3>()
  for (const { id, position } of ordered) {
    if ((typeof id === 'number' && !Number.isFinite(id)) || positions.has(id) || staticIds.has(id)) {
      throw new RangeError('NPC IDs must be unique, finite when numeric, and distinct from static collider IDs')
    }
    if (position.length !== 3 || !position.every(Number.isFinite)) {
      throw new RangeError('NPC positions must be finite XYZ vectors')
    }
    positions.set(id, [...position])
  }

  function proxy([id, [x, y, z]]: [ColliderId, Vec3]): StaticCapsule & { id: ColliderId } {
    return { id, kind: 'capsule', radius, a: [x, y + radius, z], b: [x, y + height - radius, z] }
  }

  /**
   * Apply each intent to a snapshot containing the accepted poses of earlier NPCs.
   * Other poses stay fixed for the duration of that one move. Unspecified intents are idle.
   * Rejected moves retain their prior position and report the attempted move's penetration.
   */
  function tick(intents: ReadonlyMap<ColliderId, Vec3>): NpcContactStep[] {
    for (const id of intents.keys()) {
      if (!positions.has(id)) throw new RangeError(`Unknown NPC ID: ${id}`)
    }
    const staged = new Map(positions)
    const results: NpcContactStep[] = []
    mover.setMovingColliders(Array.from(positions, proxy), { incremental: true })
    let slot = 0
    for (const [id, before] of positions) {
      const attempt = mover.move(before, intents.get(id) ?? zero, { excludeId: id })
      const accepted = attempt.maxResidualOverlap <= contactAllowance
      const position = accepted ? attempt.position : before
      if (position.some((value, axis) => value !== before[axis])) {
        mover.updateMovingCollider(slot, proxy([id, position]))
        staged.set(id, position)
      }
      slot++
      results.push({ ...attempt, id, position: [...position], accepted, blocked: !accepted || attempt.firstFraction < 1 })
    }
    positions = staged
    return results
  }

  return { tick }
}
