import createGraph from 'ngraph.graph'
import { aStar } from 'ngraph.path'
import type { Point } from '../../navmesh/types'
import { blocksBody, boxBounds, canSweep, horizontalDistance, type Blockout, type Box } from './movement'

const cellSize = 0.25
const margin = 1.5
const maxDistance = 8
const maxBoxes = 24
const neighbors = [[-1, 0], [0, -1], [-1, -1], [1, -1]] as const
const id = (x: number, z: number) => `${x},${z}`

export function findGridRepair(layout: Blockout, obstacles: readonly Box[], from: Point, goal: Point): Point[] | undefined {
  if (horizontalDistance(from, goal) > maxDistance ||
      !canSweep(layout, obstacles, from, from) || !canSweep(layout, obstacles, goal, goal)) return

  const { floor, settings: { radius } } = layout
  const lowX = Math.max(floor.min[0] + radius, Math.min(from[0], goal[0]) - margin)
  const highX = Math.min(floor.max[0] - radius, Math.max(from[0], goal[0]) + margin)
  const lowZ = Math.max(floor.min[1] + radius, Math.min(from[2], goal[2]) - margin)
  const highZ = Math.min(floor.max[1] - radius, Math.max(from[2], goal[2]) + margin)
  const boxes = obstacles.filter((box) => {
    if (!blocksBody(layout, box)) return false
    const [x0, z0, x1, z1] = boxBounds(box)
    return x0 - radius <= highX && x1 + radius >= lowX && z0 - radius <= highZ && z1 + radius >= lowZ
  })
  if (boxes.length > maxBoxes) return

  const graph = createGraph<Point, number>()
  const clear = (a: Point, b: Point) => canSweep(layout, boxes, a, b)
  for (let z = Math.ceil(lowZ / cellSize); z <= Math.floor(highZ / cellSize); z++) {
    for (let x = Math.ceil(lowX / cellSize); x <= Math.floor(highX / cellSize); x++) {
      const point: Point = [x * cellSize, floor.y, z * cellSize]
      if (!clear(point, point)) continue
      graph.addNode(id(x, z), point)
      for (const [dx, dz] of neighbors) {
        const adjacent = graph.getNode(id(x + dx, z + dz))
        if (adjacent && clear(point, adjacent.data)) {
          graph.addLink(id(x, z), adjacent.id, horizontalDistance(point, adjacent.data))
        }
      }
    }
  }

  function connect(endpoint: string, point: Point) {
    graph.addNode(endpoint, point)
    const centerX = Math.round(point[0] / cellSize)
    const centerZ = Math.round(point[2] / cellSize)
    for (let z = centerZ - 1; z <= centerZ + 1; z++) {
      for (let x = centerX - 1; x <= centerX + 1; x++) {
        const adjacent = graph.getNode(id(x, z))
        if (adjacent && clear(point, adjacent.data)) {
          graph.addLink(endpoint, adjacent.id, horizontalDistance(point, adjacent.data))
        }
      }
    }
  }

  connect('start', from)
  connect('goal', goal)
  const reversed = aStar(graph, {
    heuristic: (a, b) => horizontalDistance(a.data, b.data),
    distance: (_, __, link) => link.data
  }).find('start', 'goal')
  if (!reversed.length) return
  const path = reversed.reverse().map((node) => node.data)
  const smoothed: Point[] = []
  for (let index = 0; index < path.length - 1;) {
    let next = Math.min(index + 12, path.length - 1)
    while (next > index + 1 && !clear(path[index], path[next])) next--
    smoothed.push(path[next])
    index = next
  }
  return smoothed
}
