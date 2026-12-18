import assert from 'node:assert/strict'
import { createCharacterMover } from './index.js'
import { compareStep, contactAllowance, distance, fixtures, ground } from './fixtures.js'
import { contactBox, prepareBox } from './geometry.js'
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

console.log(JSON.stringify({ cases: results.length, commands: results.reduce((sum, item) => sum + item.steps.length, 0),
  maxPositionErrorM: Math.max(...results.flatMap(item => item.steps.map(step => step.positionErrorM))),
  maxFirstCastErrorM: Math.max(...results.flatMap(item => item.steps.map(step => step.firstCastErrorM))),
  stress, upstream, results }, null, 2))
