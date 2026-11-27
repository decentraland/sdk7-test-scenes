import { Quaternion } from '@dcl/sdk/math'
import type { Point } from '../navmesh/types'
import type { Slab } from './layout'
import { distance } from './routes'

export function slabPose(slab: Slab) {
  const dz = slab.z1 - slab.z0
  const dy = slab.y1 - slab.y0
  const angle = Math.atan2(dy, dz)
  return {
    position: [(slab.x0 + slab.x1) / 2, (slab.y0 + slab.y1) / 2 - Math.cos(angle) * .06,
      (slab.z0 + slab.z1) / 2 + Math.sin(angle) * .06] as Point,
    scale: [slab.x1 - slab.x0, .12, Math.hypot(dy, dz)] as Point,
    rotation: Quaternion.fromEulerDegrees(-angle * 180 / Math.PI, 0, 0)
  }
}

export function segmentPose(from: Point, to: Point, height: number, minimumLength = .03) {
  const d = distance(from, to)
  if (d < minimumLength) return
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  return {
    position: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + height, (from[2] + to[2]) / 2] as Point,
    scale: [.055, .055, d] as Point,
    rotation: Quaternion.fromEulerDegrees(
      -Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI,
      Math.atan2(dx, dz) * 180 / Math.PI,
      0
    )
  }
}
