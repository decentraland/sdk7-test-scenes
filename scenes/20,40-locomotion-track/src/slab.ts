import { Quaternion, Vector3 } from '@dcl/sdk/math'

export type Uphill = 'east' | 'west' | 'north' | 'south'

const DIRECTIONS: Record<Uphill, readonly [number, number]> = {
  east: [1, 0],
  west: [-1, 0],
  north: [0, 1],
  south: [0, -1]
}

export type SlabTransform = { position: Vector3; rotation: Quaternion; scale: Vector3 }

/**
 * A box whose top face is a ramp: the face's upper edge is centred on `crest`, it rises `angle` degrees towards
 * `uphill`, falls `drop` metres to its lower edge and is `width` metres wide. The box is `thickness` metres deep under
 * the face.
 */
export function slabTransform(
  crest: Vector3,
  uphill: Uphill,
  angle: number,
  drop: number,
  width: number,
  thickness: number
): SlabTransform {
  const [dx, dz] = DIRECTIONS[uphill]
  const rad = (angle * Math.PI) / 180
  const sin = Math.sin(rad)
  const cos = Math.cos(rad)
  const length = drop / sin
  const along = Vector3.create(dx * cos, sin, dz * cos)
  const normal = Vector3.create(-dx * sin, cos, -dz * sin)
  const across = Vector3.create(-dz, 0, dx)
  // Middle of the top face, moved half the thickness into the box.
  const position = Vector3.subtract(
    Vector3.subtract(crest, Vector3.scale(along, length / 2)),
    Vector3.scale(normal, thickness / 2)
  )
  // Local y is the face normal, local z runs across the slab, so local x runs along it.
  const rotation = Quaternion.lookRotation(across, normal)
  return { position, rotation, scale: Vector3.create(length, thickness, width) }
}

/** Thickness that keeps the box under the whole face down to the ground, so the side view is a solid wedge. */
export function wedgeThickness(angle: number, drop: number): number {
  return drop * Math.cos((angle * Math.PI) / 180) + 0.3
}
