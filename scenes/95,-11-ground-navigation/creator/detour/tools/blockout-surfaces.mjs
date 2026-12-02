import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const DEFAULT_CELL_SIZE = 0.15
const BAKE_SETTINGS = new Set([
  'cellSize', 'cellHeight', 'radius', 'height', 'climb', 'slope', 'minRegionSize',
  'mergeRegionSize', 'maxSimplificationError', 'maxEdgeLength', 'maxVerticesPerPoly',
  'detailSampleDistanceVoxels', 'detailSampleErrorVoxels',
])

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isPoint = (value, dimensions) => Array.isArray(value) && value.length === dimensions &&
  [...value].every((coordinate) => Number.isFinite(coordinate) && Number.isFinite(Math.fround(coordinate)))

function validateSettings(settings) {
  if (!isObject(settings) || Object.entries(settings).some(([key, value]) =>
    !BAKE_SETTINGS.has(key) || !Number.isFinite(value) || !Number.isFinite(Math.fround(value)) || value < 0)) {
    throw new Error('Unknown bake setting or invalid numeric value.')
  }
  const { cellSize, cellHeight, height, maxVerticesPerPoly, slope } = settings
  if ([cellSize, cellHeight, height].some((value) => value !== undefined && Math.fround(value) === 0) || slope > 90 ||
      (maxVerticesPerPoly !== undefined &&
        (!Number.isInteger(maxVerticesPerPoly) || maxVerticesPerPoly < 3 || maxVerticesPerPoly > 6))) {
    throw new Error('Invalid cell size, agent height, polygon vertex limit or slope.')
  }
}

function surface({ minX, minZ, maxX, maxZ }, y, walkable) {
  /** @type {[number, number, number][]} */
  const vertices = [[minX, y, minZ], [minX, y, maxZ], [maxX, y, maxZ], [maxX, y, minZ]]
  return { vertices, triangles: walkable ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2] }
}

function cellEdges(min, max, cellSize, padding) {
  const scaledMin = min / cellSize
  const scaledMax = max / cellSize
  const tolerance = padding / cellSize
  const start = Math.floor(scaledMin + tolerance)
  const end = Math.ceil(scaledMax - tolerance)
  if (start < end) return [start * cellSize, end * cellSize]

  // A nonempty footprint must still occupy a cell if both edges are within the rounding tolerance.
  const first = Math.floor(scaledMin)
  const last = Math.max(first + 1, Math.ceil(scaledMax))
  return [first * cellSize, last * cellSize]
}

function blockingFootprint(min, max, floor, cellSize, padding) {
  const minX = Math.max(min[0], floor.minX)
  const minZ = Math.max(min[2], floor.minZ)
  const maxX = Math.min(max[0], floor.maxX)
  const maxZ = Math.min(max[2], floor.maxZ)
  if (minX >= maxX || minZ >= maxZ) return undefined

  // Snap outward to touched columns. The bakers reflect SDK Z, so the grid starts at maxZ.
  const [xStart, xEnd] = cellEdges(minX - floor.minX, maxX - floor.minX, cellSize, padding)
  const [zStart, zEnd] = cellEdges(floor.maxZ - maxZ, floor.maxZ - minZ, cellSize, padding)
  // Leave room for Float32 rounding at grid lines when the bakers clip triangles to cells.
  return {
    minX: Math.max(floor.minX, floor.minX + xStart - padding),
    maxX: Math.min(floor.maxX, floor.minX + xEnd + padding),
    minZ: Math.max(floor.minZ, floor.maxZ - zEnd - padding),
    maxZ: Math.min(floor.maxZ, floor.maxZ - zStart + padding),
  }
}

function subtract(rectangle, box) {
  const { minX, minZ, maxX, maxZ } = rectangle
  const left = Math.max(minX, box.minX)
  const right = Math.min(maxX, box.maxX)
  const near = Math.max(minZ, box.minZ)
  const far = Math.min(maxZ, box.maxZ)
  if (left >= right || near >= far) return [rectangle]
  return [
    { minX, minZ, maxX: left, maxZ },
    { minX: right, minZ, maxX, maxZ },
    { minX: left, minZ, maxX: right, maxZ: near },
    { minX: left, minZ: far, maxX: right, maxZ },
  ].filter((piece) => piece.minX < piece.maxX && piece.minZ < piece.maxZ)
}

/**
 * Bake a single SDK7 floor with rectangular, floor-standing blockers.
 * @param {{ floor: { min: number[], max: number[], y: number }, boxes: { min: number[], max: number[] }[],
 *   ignoreBelow?: number, settings?: Record<string, number> }} blockout
 */
export function collectBlockoutSurfaces(blockout) {
  if (!isObject(blockout)) throw new Error('Expected a blockout object.')
  const { floor, boxes, ignoreBelow = 0, settings } = blockout
  if (!isObject(floor) || !isPoint(floor.min, 2) || !isPoint(floor.max, 2) ||
      !Number.isFinite(floor.y) || !Number.isFinite(Math.fround(floor.y)) ||
      floor.min.some((value, axis) => Math.fround(value) >= Math.fround(floor.max[axis]))) {
    throw new Error('Expected a floor with finite [x, z] bounds, positive area and a finite y.')
  }
  if (!Array.isArray(boxes)) throw new Error('Expected an array of floor-standing boxes.')
  if (!Number.isFinite(ignoreBelow) || ignoreBelow < 0) {
    throw new Error('ignoreBelow must be a nonnegative height in metres.')
  }
  if (settings !== undefined) validateSettings(settings)

  const [minX, minZ] = floor.min
  const [maxX, maxZ] = floor.max
  const bounds = { minX, minZ, maxX, maxZ }
  const cellSize = settings?.cellSize ?? DEFAULT_CELL_SIZE
  const padding = Math.max(cellSize, ...floor.min.map(Math.abs), ...floor.max.map(Math.abs)) * 2 ** -20
  if (padding >= cellSize / 4) throw new Error('Cell size is too small for the floor coordinates.')

  let walkable = [bounds]
  const blocked = []
  for (const [index, box] of boxes.entries()) {
    if (!isObject(box) || !isPoint(box.min, 3) || !isPoint(box.max, 3) ||
        box.min.some((value, axis) => value >= box.max[axis]) || box.min[1] !== floor.y) {
      throw new Error(`boxes[${index}] must have finite, increasing [x, y, z] bounds and start at floor.y.`)
    }
    if (box.max[1] < floor.y + ignoreBelow) continue
    const footprint = blockingFootprint(box.min, box.max, bounds, cellSize, padding)
    if (!footprint) continue
    walkable = walkable.flatMap((piece) => subtract(piece, footprint))
    blocked.push(footprint)
  }

  // Down-facing floor patches occupy the blocker columns without creating a ledge or a walkable box top.
  const surfaces = walkable.map((piece) => surface(piece, floor.y, true))
    .concat(blocked.map((piece) => surface(piece, floor.y, false)))
  return settings === undefined ? { surfaces } : { surfaces, settings }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, output, ...extra] = process.argv.slice(2)
  if (!input || !output || extra.length) throw new Error('Usage: node blockout-surfaces.mjs <blockout.json> <surfaces.json>')
  const result = collectBlockoutSurfaces(JSON.parse(await readFile(input, 'utf8')))
  await writeFile(output, JSON.stringify(result, null, 2) + '\n')
  console.log(`Wrote ${result.surfaces.length} floor surfaces to ${output}`)
}
