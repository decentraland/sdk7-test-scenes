import type { Capsule, StaticSphere, Vec3 } from '../index'

const centers: Vec3[] = [
  [0.744638, 0.8, -0.536720], [1.290125, 0.8, 0.657871], [2.034763, 0.8, -0.423849],
  [2.580250, 0.8, 0.770743], [3.324888, 0.8, -0.310978]
]

export const longFrameExample: { body: Capsule; start: Vec3; command: Vec3; obstacles: StaticSphere[] } = {
  body: { radius: 0.3, height: 1.6 },
  start: [0, 0, 0],
  command: [5, 0, 0],
  obstacles: centers.map(center => ({ kind: 'sphere', center, radius: 0.25 }))
}
