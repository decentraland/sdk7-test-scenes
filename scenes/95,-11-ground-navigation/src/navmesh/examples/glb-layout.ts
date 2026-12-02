import type { TwoFloorLayout } from './two-floors'

export const glbLayout = {
  model: 'models/navmesh-example/two-floors.glb',
  start: [12.4, 0, 2.6],
  goal: [8, 3, 11.5],
  isolated: { start: [8, 0, 7], goal: [7.5, 3, 3] },
} as const satisfies TwoFloorLayout
