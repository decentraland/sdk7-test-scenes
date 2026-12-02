import { init } from 'recast-navigation'
import type { Point } from '../../src/arena'
import { floor } from '../../tools/catalog/ground'
import { createTraversalNavigator } from '../../tools/sdk-detour-probe/traversal-routing'

await init()
const ledges = [floor(0, 3, 0, 6), floor(6, 9, 0, 6), floor(6, 9, 0, 6, 3)]
const unlinked = createTraversalNavigator('detour', ledges, 0.2, 1.3)
const start: Point = [1, 0, 3]
const lower: Point = [8, 0, 3]
const upper: Point = [8, 3, 3]
const projected = [start, lower, upper].map(point => unlinked.route(point, point).points[0])
console.log('projected', projected)
unlinked.dispose?.()
const cases = [['inside', 5.82, 0, ledges], ['outside', 5.42, 0, ledges],
  ['floorRemoved', 5.82, 0, [ledges[0], ledges[2]]], ['intentionalUpper', 6.24, 3, ledges]] as const
for (const mode of ['none', 'start', 'end', 'both'] as const) {
  for (const [label, x, y, faces] of cases) {
    const fromY = mode === 'start' || mode === 'both' ? projected[0][1] : 0
    const toY = mode === 'end' || mode === 'both' ? projected[y === 0 ? 1 : 2][1] : y
    const nav = createTraversalNavigator('detour', faces, 0.2, 1.3, [{ from: [2, fromY, 3], to: [x, toY, 3], radius: 0.5 }])
    console.log(mode, label, nav.route(start, lower).status, nav.route(start, upper).status)
    nav.dispose?.()
  }
}
