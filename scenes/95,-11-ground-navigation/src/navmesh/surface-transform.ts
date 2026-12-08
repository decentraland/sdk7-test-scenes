import type { Point, Surface } from './types'

export type Rotation = readonly [number, number, number, number]
export type Placement = { translation?: Point; rotation?: Rotation; scale?: Point }

export function transformPosition(point: Point, transform: Placement): Point {
  const { scale = [1, 1, 1], translation = [0, 0, 0], rotation = [0, 0, 0, 1] } = transform
  const [x, y, z] = [point[0] * scale[0], point[1] * scale[1], point[2] * scale[2]]
  const [qx, qy, qz, qw] = rotation
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  return [
    (x + qw * tx + qy * tz - qz * ty) + translation[0],
    (y + qw * ty + qz * tx - qx * tz) + translation[1],
    (z + qw * tz + qx * ty - qy * tx) + translation[2]
  ]
}

/** Placements are ordered from the model's entity through its SDK parents. */
export function placeSurface(surface: Surface, placements: readonly Placement[]): Surface {
  const determinant = placements.reduce((sign, { scale: [x, y, z] = [1, 1, 1] }) => sign * x * y * z, 1)
  if (!Number.isFinite(determinant) || determinant === 0) throw new RangeError('Expected nonsingular scene placement.')
  const triangles = [...surface.triangles]
  if (determinant < 0) {
    for (let i = 0; i < triangles.length; i += 3) {
      const b = triangles[i + 1]
      triangles[i + 1] = triangles[i + 2]
      triangles[i + 2] = b
    }
  }
  return {
    vertices: surface.vertices.map((vertex) => placements.reduce(transformPosition, vertex)),
    triangles,
  }
}
