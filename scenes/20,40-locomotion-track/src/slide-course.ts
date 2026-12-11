import {
  Billboard,
  BillboardMode,
  engine,
  Material,
  MeshCollider,
  MeshRenderer,
  TextShape,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import {
  EDGE_LEDGE,
  EDGE_STEP,
  PIT,
  SLIDE_DROP,
  SLIDE_LANES,
  SLIDE_TOWER,
  SLIDE_WIDTH,
  TROUGH_APEX_X,
  TROUGH_PLATEAU_EAST_X,
  TROUGH_PLATEAU_WEST_X,
  TROUGH_RIM,
  TROUGHS
} from './layout'
import { slabTransform, Uphill, wedgeThickness } from './slab'

// Every face here is steeper than Unity Explorer's 46 degree slope limit; two shades tell neighbours apart.
const STEEP = Color4.create(0.85, 0.3, 0.25, 1)
const STEEP_DARK = Color4.create(0.68, 0.24, 0.2, 1)
const BLOCK = Color4.create(0.45, 0.55, 0.7, 1)
const EDGE_COLOR = Color4.Yellow()
// The long slabs start this far under the ground, so no lip is left where a face meets the floor.
const BELOW = 0.2

function solid(position: Vector3, rotation: Quaternion, scale: Vector3, color: Color4) {
  const e = engine.addEntity()
  Transform.create(e, { position, rotation, scale })
  MeshRenderer.setBox(e)
  MeshCollider.setBox(e)
  Material.setPbrMaterial(e, { albedoColor: color, roughness: 1, metallic: 0 })
}

function boxBetween(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: Color4) {
  solid(
    Vector3.create((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
    Quaternion.Identity(),
    Vector3.create(x1 - x0, y1 - y0, z1 - z0),
    color
  )
}

function slab(
  crest: Vector3,
  uphill: Uphill,
  angle: number,
  drop: number,
  width: number,
  thickness: number,
  color: Color4
) {
  const { position, rotation, scale } = slabTransform(crest, uphill, angle, drop, width, thickness)
  solid(position, rotation, scale, color)
}

/** A thin painted strip on a horizontal surface (no collider). */
function paint(x0: number, x1: number, y: number, z0: number, z1: number, color: Color4) {
  const e = engine.addEntity()
  Transform.create(e, {
    position: Vector3.create((x0 + x1) / 2, y + 0.01, (z0 + z1) / 2),
    rotation: Quaternion.fromEulerDegrees(90, 0, 0),
    scale: Vector3.create(x1 - x0, z1 - z0, 1)
  })
  MeshRenderer.setPlane(e)
  Material.setBasicMaterial(e, { diffuseColor: color })
}

function sign(x: number, y: number, z: number, text: string, fontSize: number) {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(x, y, z) })
  TextShape.create(e, { text, fontSize, textColor: Color4.White(), outlineWidth: 0.1, outlineColor: Color3.Black() })
  Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
}

/** Long slabs falling west from the tower top, and the short one that ends in mid-air. */
function createSlideLanes() {
  const { xMin, xMax, height, zMin, zMax } = SLIDE_TOWER
  boxBetween(xMin, xMax, 0, height, zMin, zMax, BLOCK)
  const drop = height + BELOW
  SLIDE_LANES.forEach(({ angle, zMin: laneZ }, i) => {
    const z = laneZ + SLIDE_WIDTH / 2
    const color = i % 2 === 0 ? STEEP : STEEP_DARK
    slab(Vector3.create(xMin, height, z), 'east', angle, drop, SLIDE_WIDTH, wedgeThickness(angle, drop), color)
    // Edge line on the tower top and a line 1 m back, where the slide-<angle> spawn point stands.
    paint(xMin, xMin + 0.1, height, laneZ, laneZ + SLIDE_WIDTH, EDGE_COLOR)
    paint(xMin + 0.98, xMin + 1.02, height, laneZ, laneZ + SLIDE_WIDTH, Color4.White())
    sign(xMin + 2, height + 1.2, z, `${angle}°`, 6)
  })

  const { angle, length, zMin: dropZ } = SLIDE_DROP
  const z = dropZ + SLIDE_WIDTH / 2
  const dropHeight = length * Math.sin((angle * Math.PI) / 180)
  slab(Vector3.create(xMin, height, z), 'east', angle, dropHeight, SLIDE_WIDTH, 0.5, STEEP)
  paint(xMin, xMin + 0.1, height, dropZ, dropZ + SLIDE_WIDTH, EDGE_COLOR)
  paint(xMin + 0.98, xMin + 1.02, height, dropZ, dropZ + SLIDE_WIDTH, Color4.White())
  sign(xMin + 2, height + 1.2, z, `${angle}° drop`, 6)

  sign(xMax - 1, height + 4, (zMin + zMax) / 2, 'SLIDE', 16)
}

/**
 * Two faces meeting at a line on the ground, between plateaus TROUGH_RIM high. A 0.3 m capsule rests on both faces
 * with its bottom 0.3 m above the line, clear of the floor.
 */
function createTroughs() {
  for (const { west, east, zMin, zMax } of TROUGHS) {
    const z = (zMin + zMax) / 2
    const width = zMax - zMin
    const westRim = TROUGH_APEX_X - TROUGH_RIM / Math.tan((west * Math.PI) / 180)
    const eastRim = TROUGH_APEX_X + TROUGH_RIM / Math.tan((east * Math.PI) / 180)
    const westThickness = wedgeThickness(west, TROUGH_RIM)
    const eastThickness = wedgeThickness(east, TROUGH_RIM)
    slab(Vector3.create(westRim, TROUGH_RIM, z), 'west', west, TROUGH_RIM, width, westThickness, STEEP)
    slab(Vector3.create(eastRim, TROUGH_RIM, z), 'east', east, TROUGH_RIM, width, eastThickness, STEEP_DARK)
    boxBetween(TROUGH_PLATEAU_WEST_X, westRim, 0, TROUGH_RIM, zMin, zMax, BLOCK)
    boxBetween(eastRim, TROUGH_PLATEAU_EAST_X, 0, TROUGH_RIM, zMin, zMax, BLOCK)
    // Rim line, and a line 1 m back where the trough spawn points stand.
    paint(westRim - 0.1, westRim, TROUGH_RIM, zMin, zMax, EDGE_COLOR)
    paint(westRim - 1.02, westRim - 0.98, TROUGH_RIM, zMin, zMax, Color4.White())
    sign(TROUGH_PLATEAU_WEST_X + 1, TROUGH_RIM + 1.2, z, `V ${west}°/${east}°`, 6)
  }
}

/** Four faces meeting at a point on the ground, inside a ring PIT.rim high. */
function createPit() {
  const { x, z, angle, rim, ring } = PIT
  const hole = rim / Math.tan((angle * Math.PI) / 180)
  const outer = hole + ring
  const thickness = wedgeThickness(angle, rim)
  // Each face is as wide as the hole at the rim; where neighbours overlap, the overlap is under the other face.
  slab(Vector3.create(x + hole, rim, z), 'east', angle, rim, 2 * hole, thickness, STEEP)
  slab(Vector3.create(x - hole, rim, z), 'west', angle, rim, 2 * hole, thickness, STEEP)
  slab(Vector3.create(x, rim, z + hole), 'north', angle, rim, 2 * hole, thickness, STEEP_DARK)
  slab(Vector3.create(x, rim, z - hole), 'south', angle, rim, 2 * hole, thickness, STEEP_DARK)
  paint(x - outer, x + outer, rim, z - hole - 1.02, z - hole - 0.98, Color4.White())
  boxBetween(x - outer, x + outer, 0, rim, z - outer, z - hole, BLOCK)
  boxBetween(x - outer, x + outer, 0, rim, z + hole, z + outer, BLOCK)
  boxBetween(x - outer, x - hole, 0, rim, z - hole, z + hole, BLOCK)
  boxBetween(x + hole, x + outer, 0, rim, z - hole, z + hole, BLOCK)
  sign(x, rim + 4, z, `PIT ${angle}°`, 10)
}

/** A ledge and a step with lines 0.1, 0.2 and 0.3 m back from their west edge. */
function createEdges() {
  for (const { xMin, xMax, height, zMin, zMax } of [EDGE_LEDGE, EDGE_STEP]) {
    boxBetween(xMin, xMax, 0, height, zMin, zMax, BLOCK)
    paint(xMin, xMin + 0.02, height, zMin, zMax, EDGE_COLOR)
    for (const back of [0.1, 0.2, 0.3])
      paint(xMin + back - 0.01, xMin + back + 0.01, height, zMin, zMax, Color4.White())
    sign(xMin + 2, height + 2, (zMin + zMax) / 2, `edge ${height} m`, 6)
  }
}

/** Steep faces for sliding, east of the stairs and the slopes plateau. */
export function createSlideCourse() {
  createSlideLanes()
  createTroughs()
  createPit()
  createEdges()
}
