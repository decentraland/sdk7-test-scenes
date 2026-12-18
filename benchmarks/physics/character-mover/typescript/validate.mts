import assert from 'node:assert/strict'
import { createCharacterMover } from './index.js'
import { compareStep, contactAllowance, distance, fixtures, ground } from './fixtures.js'
import { contactBox, prepareBox } from './geometry.js'
import { checkRoundFixture, roundFixtures } from './round-fixtures.js'
import type { StaticBox, Vec3 } from './index.js'

const results = fixtures.map(fixture => {
  const mover = createCharacterMover(fixture.body, fixture.boxes)
  let position = fixture.start
  const steps = fixture.desired.map((delta, index) => {
    const step = mover.move(position, delta)
    position = step.position
    return { position, ...compareStep(fixture, index, step) }
  })
  return { id: fixture.id, steps }
})

const body = fixtures[0].body
const wall: StaticBox = { min: [1.4, 0, -6], max: [1.5, 2, 6] }
const stress: string[] = []

function safe(result: ReturnType<ReturnType<typeof createCharacterMover>['move']>) {
  assert.ok(result.position.every(Number.isFinite))
  assert.ok(result.maxResidualOverlap <= contactAllowance + 1e-6, 'The capsule exceeds the 6 mm contact allowance')
}

const deep = createCharacterMover(body, [ground, { min: [1.4, 0, -1], max: [2.2, 2, 1] }])
const depenetrated = deep.move([2.07, 0, 0], [0, 0, 0])
safe(depenetrated)
assert.ok(depenetrated.position[0] >= 2.2 + body.radius - contactAllowance, 'Zero input must still depenetrate the capsule')
stress.push('initial deep overlap')

const mover = createCharacterMover(body, [ground, wall])
let tangent = mover.move([0, 0, 0], [3, 0, 0]).position
const touchX = tangent[0]
for (let index = 0; index < 64; index++) {
  const result = mover.move(tangent, [0, 0, 0.05])
  safe(result)
  tangent = result.position
}
assert.ok(distance(tangent, [touchX, 0, 3.2]) < contactAllowance, 'Sustained tangent travel must not snag or drift')
const away = mover.move(tangent, [-0.5, 0, 0.2])
assert.ok(distance(away.position, [touchX - 0.5, 0, 3.4]) < contactAllowance, 'Movement away from contact must remain free')
stress.push('repeated tangency and motion away')

const fineWall = createCharacterMover(body, [ground, { min: [1, 0, -6], max: [1.1, 2, 6] }])
const fineStart = fineWall.move([0, 0, 0], [2, 0, 0]).position
const nearTangent = fineWall.move(fineStart, [5e-7, 0, 1])
safe(nearTangent)
assert.ok(distance(nearTangent.position, [fineStart[0], fineStart[1], 1]) < 1e-6,
  'A sub-micrometre inward component must preserve the metre-long tangential step')
stress.push('almost tangent step after impact')

const dropped = mover.move([-2, 4, 0], [0.4, -12, 0.3])
safe(dropped)
assert.ok(distance(dropped.position, [-1.6, 0, 0.3]) <= contactAllowance, 'A long 3D step must stop at the floor and preserve horizontal travel')
stress.push('long diagonal fall')

const cornerWall: StaticBox = { min: [-6, 0, 1.4], max: [6, 2, 1.5] }
const corner = createCharacterMover(body, [ground, wall, cornerWall]).move([0, 0, 0], [3, 0, 3])
const reversed = createCharacterMover(body, [cornerWall, wall, ground]).move([0, 0, 0], [3, 0, 3])
safe(corner)
safe(reversed)
assert.ok(distance(corner.position, reversed.position) <= 1e-6, 'Simultaneous perpendicular constraints must agree after reversing box order')
stress.push('simultaneous corner under insertion reversal')

const taperAngle = 5 * Math.PI / 180
const wedge = [1, -1].map((side): StaticBox => {
  const x = side * 0.395 * Math.cos(taperAngle)
  const z = 0.395 * Math.sin(taperAngle)
  return { min: [x - 0.1, -5, z - 5], max: [x + 0.1, 5, z + 5], yaw: side * taperAngle }
})
const wedgeMover = createCharacterMover(body, wedge)
const climb = wedgeMover.move([0, 0, 0], [0, 1, 1])
safe(climb)
assert.ok(distance(climb.position, [0, 1, 0]) < 1e-6, 'The wedge must block forward motion and preserve vertical sliding')
stress.push('vertical slide in a narrow wedge')
const wedgeRecovery = wedgeMover.move([0, 0, 0.1], [0, 0, 0])
safe(wedgeRecovery)
assert.ok(distance(wedgeRecovery.position, [0, 0, 0]) < 1e-6, 'A feasible two-plane correction must recover from the narrow wedge')
stress.push('initial overlap in a narrow wedge')

const distant = Array.from({ length: 1_024 }, (_, index): StaticBox => {
  const x = 20 + index % 32 * 2
  const z = 20 + Math.floor(index / 32) * 2
  return { min: [x, 0, z], max: [x + 1, 2, z + 1], yaw: Math.PI / 6 }
})
const delta: Vec3 = [3, 0, 1]
assert.deepEqual(createCharacterMover(body, [...distant, ground, wall]).move([0, 0, 0], delta),
  mover.move([0, 0, 0], delta), 'Distant indexed boxes must leave a local movement result unchanged')
stress.push('1024 distant rotated boxes')

const sphereSweep = createCharacterMover({ radius: 0.2, height: 2.4 }, [
  { kind: 'sphere', center: [0, 0, 0], radius: 0.5 }
]).move([-2, -1.2, 0], [4, 0, 0])
safe(sphereSweep)
assert.ok(distance(sphereSweep.position, [-0.695, -1.2, 0]) < 1e-6,
  'A long step must stop at the rounded sphere surface')
stress.push('capsule sweep against sphere')

const crossCapsule = createCharacterMover(body, [ground,
  { kind: 'capsule', a: [0, 1, -1], b: [0, 1, 1], radius: 0.2 }
])
const faceHit = crossCapsule.move([-10, 0, 0], [20, 0, 0])
safe(faceHit)
assert.ok(distance(faceHit.position, [-0.495, 0, 0]) < 1e-6, 'The crossed capsule cores must hit the offset face')
const edgeHit = crossCapsule.move([-10, 0, 1.3], [20, 0, 0])
safe(edgeHit)
const edgeX = Math.sqrt(0.495 ** 2 - 0.3 ** 2)
assert.ok(Math.abs(edgeHit.firstFraction - (10 - edgeX) / 20) < 1e-6, 'The rounded edge must hit at its analytic distance')
assert.ok(edgeHit.position[2] > 1.3, 'A glancing capsule hit must slide around the end')
const tiltedCapsule = createCharacterMover({ radius: 0.2, height: 2.4 }, [
  { kind: 'capsule', a: [-1, -1, 0], b: [1, 1, 0], radius: 0.3 }
])
const tiltHit = tiltedCapsule.move([0.75, -0.45, -1], [0, 0, 2])
safe(tiltHit)
assert.ok(distance(tiltHit.position, [0.75, -0.45, -0.495]) < 1e-6, 'A tilted capsule must use the slanted core boundary')
stress.push('capsule sweep across rounded face and edge')

const sphereOnAxis = createCharacterMover({ radius: 0.2, height: 0.4 }, [
  { kind: 'capsule', a: [0, 0, 0], b: [2, 2, 0], radius: 0.3 }
]).move([1, 0.8, 0], [0, 0, 0])
safe(sphereOnAxis)
const axialShift = sphereOnAxis.position[0] - 1 + (sphereOnAxis.position[1] - 0.8)
assert.ok(Math.abs(axialShift) < 1e-6 && Math.abs(distance(sphereOnAxis.position, [1, 0.8, 0]) - 0.495) < 1e-6,
  'A sphere on a tilted axis must recover in one perpendicular correction')
stress.push('sphere mover on the core of a tilted capsule')

// Fixtures adapted from Box3D v0.1.0 test/test_mover.c (Erin Catto, MIT).
const upstream: string[] = []
const zero: Vec3 = [0, 0, 0]
const planeBody = { radius: 0.3, height: 1.6 }
const depths = [0.5, 1]
const parallelBoxes = depths.map((depth): StaticBox => ({
  min: [-5, -5, -3], max: [5, 8, depth - planeBody.radius]
}))
for (const [index, box] of parallelBoxes.entries()) {
  const contact = contactBox(prepareBox(box, planeBody), zero)
  assert.ok(contact, 'ParallelPlanes must generate both contacts')
  assert.ok(distance(contact.normal, [0, 0, 1]) < 1e-6)
  assert.ok(Math.abs(contact.depth - depths[index]) < 1e-6)
}
const parallel = createCharacterMover(planeBody, parallelBoxes).move(zero, zero)
const parallelReversed = createCharacterMover(planeBody, [...parallelBoxes].reverse()).move(zero, zero)
safe(parallel)
safe(parallelReversed)
assert.ok(distance(parallel.position, [0, 0, 1]) < 0.0055, 'ParallelPlanes must satisfy the deeper plane')
assert.ok(distance(parallel.position, parallelReversed.position) < 1e-6, 'ParallelPlanes must agree in both orders')
upstream.push('ParallelPlanes')

// GamePlanes shifts the start to zero. Rotate both normals about Z so that the
// two original planes can be represented by the front faces of yawed boxes.
const gameStartZ = -73.6880798
const gamePlanes: { normal: Vec3; offset: number }[] = [
  { normal: [0.23941046, 0, 0.970918416], offset: 0.390724182 - 0.970918416 * gameStartZ },
  { normal: [0, 0, 1], offset: 1.49998093 - gameStartZ }
]
const gameBoxes = gamePlanes.map(({ normal: [nx, , nz], offset }): StaticBox => {
  const front = offset - planeBody.radius
  const back = -100
  const center = (front + back) / 2
  const halfDepth = (front - back) / 2
  return {
    min: [nx * center - 100, -100, nz * center - halfDepth],
    max: [nx * center + 100, 100, nz * center + halfDepth],
    yaw: Math.atan2(-nx, nz)
  }
})
for (const [index, box] of gameBoxes.entries()) {
  const plane = gamePlanes[index]
  const contact = contactBox(prepareBox(box, planeBody), zero)
  assert.ok(contact && distance(contact.normal, plane.normal) < 1e-6 && Math.abs(contact.depth - plane.offset) < 1e-6,
    'GamePlanes must reproduce the original deep contact planes')
}
for (const boxes of [gameBoxes, [...gameBoxes].reverse()]) {
  const game = createCharacterMover(planeBody, boxes).move(zero, zero)
  safe(game)
  const [x, y, z] = game.position
  assert.ok(Math.abs(y) < 1e-6 && Math.abs(z - gamePlanes[1].offset) <= contactAllowance,
    'GamePlanes must resolve the deep contact without a vertical shift')
  for (const { normal: [nx, , nz], offset } of gamePlanes) {
    assert.ok(offset - (nx * x + nz * z) <= contactAllowance, 'GamePlanes must satisfy both contact planes')
  }
}
upstream.push('GamePlanes')

// Rotate the cube and capsule together by +90° about Z to make the capsule upright.
const cube: StaticBox = { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] }
const hullBody = { radius: 0.2, height: 1 }
const hull = prepareBox(cube, hullBody)
const hullMover = createCharacterMover(hullBody, [cube])
const separated: Vec3 = [-5, -0.5, 0]
assert.equal(contactBox(hull, separated), undefined, 'MoverHullSeparated must produce no contact')
assert.deepEqual(hullMover.move(separated, zero).position, separated)
upstream.push('MoverHullSeparated')

const touching: Vec3 = [-0.6, -0.5, 0]
const contact = contactBox(hull, touching)
assert.ok(contact, 'MoverHullTouching must produce a contact')
assert.ok(distance(contact.normal, [-1, 0, 0]) < 1e-6, 'MoverHullTouching must face out of the box')
assert.ok(Math.abs(contact.depth - 0.1) < 1e-4, 'MoverHullTouching must have 0.1 m penetration')
const recoveredTouch = hullMover.move(touching, zero)
safe(recoveredTouch)
assert.ok(distance(recoveredTouch.position, [-0.7, -0.5, 0]) <= contactAllowance)
upstream.push('MoverHullTouching')

const innerBody = { radius: 0.1, height: 0.6 }
const inside: Vec3 = [0, -0.3, 0]
const innerContact = contactBox(prepareBox(cube, innerBody), inside)
// The C GJK guard drops this contact. The analytic box contact can recover it.
assert.ok(innerContact && innerContact.depth > 0, 'MoverHullDeepOverlap must produce a recovery contact')
assert.ok(Math.abs(Math.hypot(...innerContact.normal) - 1) < 1e-6, 'Recovery needs a unit normal')
const recoveredInside = createCharacterMover(innerBody, [cube]).move(inside, zero)
safe(recoveredInside)
assert.ok(distance(recoveredInside.position, inside) >= 0.6 - contactAllowance,
  'MoverHullDeepOverlap must recover the capsule from inside the box')
upstream.push('MoverHullDeepOverlap')

for (const fixture of roundFixtures) {
  checkRoundFixture(fixture)
  upstream.push(fixture.id)
}

console.log(JSON.stringify({ cases: results.length, commands: results.reduce((sum, item) => sum + item.steps.length, 0),
  maxPositionErrorM: Math.max(...results.flatMap(item => item.steps.map(step => step.positionErrorM))),
  maxFirstCastErrorM: Math.max(...results.flatMap(item => item.steps.map(step => step.firstCastErrorM))),
  stress, upstream, results }, null, 2))
