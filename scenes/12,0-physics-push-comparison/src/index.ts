import {
  engine,
  Entity,
  Material,
  MeshCollider,
  MeshRenderer,
  Physics,
  TextShape,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { movePlayerTo } from '~system/RestrictedActions'
import {
  DROP_HEIGHT,
  DROP_TRIGGER_HEIGHT,
  FORCE_SECONDS,
  FORCE_UP,
  IMPULSE_UP,
  KNOCKBACK,
  Result,
  resultKey,
  results,
  status,
  Style,
  TestId
} from './state'
import { setupUi } from './ui'

// Each test has two pads: one pushes with the legacy rules (the SDK default), the other with
// `{ legacy: false }`. Stepping on a pad runs its test once and records how the player moved.

type Pad = { test: TestId; style: Style; x: number; z: number; armed: boolean }

const PAD_SIZE = 2.5
const PAD_HEIGHT = 0.2
const LEGACY_COLOR = Color4.create(1, 0.55, 0.1, 1)
const PHYSICS_COLOR = Color4.create(0.2, 0.5, 1, 1)
const KNOCKBACK_LANE_Z = 4
const SIGN_DEPTH = 0.06 // a sign board's thickness; its texts sit this far from its centre, clear of both faces
const MAX_RUN_SECONDS = 20
const KNOCKBACK_SECONDS = 4 // a knockback run's length at most: the push has faded by then
const AIRBORNE_HEIGHT = 0.3 // m above the pad: over this the push threw the player up
const LANDED_HEIGHT = 0.1 // m above the pad: under this the player is back on the ground
const NOT_PUSHED_SECONDS = 1 // a player still on the ground after this was not pushed
const MAX_FORCE_HEIGHT = 30 // m above the pad: the force test stops here, under the scene's height limit

// White text with a black outline, on a dark sign board.
const READABLE = {
  textColor: Color4.White(),
  outlineColor: Color3.Black(),
  outlineWidth: 0.25,
  shadowColor: Color3.Black(),
  shadowOffsetX: 1,
  shadowOffsetY: -1,
  shadowBlur: 1
}

const pads: Pad[] = [
  { test: 'impulse-up', style: 'legacy', x: 4, z: 6, armed: true },
  { test: 'impulse-up', style: 'physics', x: 4, z: 12, armed: true },
  { test: 'impulse-falling', style: 'legacy', x: 12, z: 6, armed: true },
  { test: 'impulse-falling', style: 'physics', x: 12, z: 12, armed: true },
  { test: 'force-up', style: 'legacy', x: 20, z: 6, armed: true },
  { test: 'force-up', style: 'physics', x: 20, z: 12, armed: true },
  { test: 'knockback', style: 'legacy', x: 26, z: KNOCKBACK_LANE_Z, armed: true },
  { test: 'knockback', style: 'physics', x: 30, z: KNOCKBACK_LANE_Z, armed: true }
]

const LABELS: Record<TestId, string> = {
  'impulse-up': 'A. Impulse up',
  'impulse-falling': 'B. Impulse while falling',
  'force-up': 'C. Force up',
  knockback: 'D. Knockback'
}

type Run = {
  pad: Pad
  start: Vector3
  // 'lifting': waiting for the falling test's teleport; 'dropping': falling toward the trigger height;
  // 'measuring': the push was applied and the result is being recorded
  phase: 'lifting' | 'dropping' | 'measuring'
  seconds: number // since the phase began
  peak: number
  distance: number
  last: Vector3
  stillFor: number
  heightOneSecondBeforeEnd: number | undefined
}

let run: Run | undefined
let forceSource: Entity

export function main() {
  forceSource = engine.addEntity()
  for (const pad of pads) buildPad(pad)
  buildKnockbackLane()
  engine.addSystem(update)
  setupUi()
}

function buildPad(pad: Pad) {
  const entity = engine.addEntity()
  Transform.create(entity, {
    position: Vector3.create(pad.x, PAD_HEIGHT / 2, pad.z),
    scale: Vector3.create(PAD_SIZE, PAD_HEIGHT, PAD_SIZE)
  })
  MeshRenderer.setBox(entity)
  MeshCollider.setBox(entity)
  Material.setPbrMaterial(entity, { albedoColor: pad.style === 'legacy' ? LEGACY_COLOR : PHYSICS_COLOR })

  buildSign(Vector3.create(pad.x, 2.8, pad.z), `${LABELS[pad.test]}\n${pad.style}`, 3, 4.2, 1)
}

// A dark board with the same text on both faces, so it reads from either side against any background.
function buildSign(position: Vector3, text: string, fontSize: number, width: number, height: number) {
  const board = engine.addEntity()
  Transform.create(board, { position, scale: Vector3.create(width, height, SIGN_DEPTH) })
  MeshRenderer.setBox(board)
  Material.setBasicMaterial(board, { diffuseColor: Color4.create(0.05, 0.05, 0.08, 1) })

  // text reads from the side its entity's back points at: one face as it is, the other turned around
  const faces = [
    { z: -SIGN_DEPTH, rotation: Quaternion.Identity() },
    { z: SIGN_DEPTH, rotation: Quaternion.fromEulerDegrees(0, 180, 0) }
  ]
  for (const face of faces) {
    const label = engine.addEntity()
    Transform.create(label, {
      position: Vector3.create(position.x, position.y, position.z + face.z),
      rotation: face.rotation
    })
    TextShape.create(label, { text, fontSize, ...READABLE })
  }
}

// Distance marks every 2 m along the knockback lane.
function buildKnockbackLane() {
  for (let metres = 2; metres <= 26; metres += 2) {
    const mark = engine.addEntity()
    Transform.create(mark, {
      position: Vector3.create(28, 0.02, KNOCKBACK_LANE_Z + metres),
      scale: Vector3.create(6, 0.02, 0.08)
    })
    MeshRenderer.setBox(mark)

    buildSign(Vector3.create(28, 0.6, KNOCKBACK_LANE_Z + metres), `${metres} m`, 2, 1.1, 0.45)
  }
}

function onPad(pad: Pad, position: Vector3, margin: number): boolean {
  const half = PAD_SIZE / 2 + margin
  return Math.abs(position.x - pad.x) < half && Math.abs(position.z - pad.z) < half
}

function update(dt: number) {
  const player = Transform.getOrNull(engine.PlayerEntity)
  if (player === null || dt <= 0) return
  const position = player.position

  if (run !== undefined) {
    step(run, position, dt)
    return
  }

  for (const pad of pads) {
    if (!pad.armed) {
      // a pad fires again only after the player has stepped off it
      if (!onPad(pad, position, 0.5)) pad.armed = true
      continue
    }
    if (onPad(pad, position, 0) && position.y < 2.5) {
      pad.armed = false
      start(pad, position)
      return
    }
  }
}

function start(pad: Pad, position: Vector3) {
  run = {
    pad,
    start: Vector3.clone(position),
    phase: 'measuring',
    seconds: 0,
    peak: 0,
    distance: 0,
    last: Vector3.clone(position),
    stillFor: 0,
    heightOneSecondBeforeEnd: undefined
  }
  const options = { legacy: pad.style === 'legacy' }
  status.text = `Running ${LABELS[pad.test]} (${pad.style})`

  switch (pad.test) {
    case 'impulse-up':
      Physics.applyImpulseToPlayer(Vector3.create(0, IMPULSE_UP, 0), options)
      break
    case 'knockback':
      Physics.applyImpulseToPlayer(Vector3.create(0, 0, KNOCKBACK), options)
      break
    case 'force-up':
      Physics.applyForceToPlayer(forceSource, Vector3.create(0, FORCE_UP, 0), options)
      break
    case 'impulse-falling':
      run.phase = 'lifting'
      movePlayerTo({
        newRelativePosition: Vector3.create(pad.x, position.y + DROP_HEIGHT, pad.z)
      }).catch((error) => console.error('movePlayerTo failed', error))
      break
  }
}

function step(current: Run, position: Vector3, dt: number) {
  current.seconds += dt
  const height = position.y - current.start.y

  if (current.phase === 'lifting') {
    if (height > DROP_HEIGHT / 2) {
      current.phase = 'dropping'
    } else if (current.seconds > 3) {
      status.text = 'The teleport for test B did not happen; step off and on again'
      run = undefined
    }
    return
  }

  if (current.phase === 'dropping') {
    if (height <= DROP_TRIGGER_HEIGHT) {
      Physics.applyImpulseToPlayer(Vector3.create(0, IMPULSE_UP, 0), { legacy: current.pad.style === 'legacy' })
      current.phase = 'measuring'
      current.seconds = 0
      current.last = Vector3.clone(position)
    }
    return
  }

  current.peak = Math.max(current.peak, height)
  const dx = position.x - current.start.x
  const dz = position.z - current.start.z
  current.distance = Math.max(current.distance, Math.sqrt(dx * dx + dz * dz))

  const speed = Vector3.distance(position, current.last) / dt
  current.stillFor = speed < 0.2 ? current.stillFor + dt : 0
  current.last = Vector3.clone(position)

  if (current.pad.test === 'force-up') {
    if (current.heightOneSecondBeforeEnd === undefined && current.seconds >= FORCE_SECONDS - 1) {
      current.heightOneSecondBeforeEnd = height
    }
    if (current.seconds >= FORCE_SECONDS || height > MAX_FORCE_HEIGHT) {
      Physics.removeForceFromPlayer(forceSource)
      const lastSecond = current.heightOneSecondBeforeEnd
      // a run cut short by the height limit has no full last second: report the mean over the run
      const endVerticalSpeed =
        lastSecond !== undefined && current.seconds >= FORCE_SECONDS
          ? (height - lastSecond) / (current.seconds - (FORCE_SECONDS - 1))
          : height / current.seconds
      finish(current, height, endVerticalSpeed)
    }
    return
  }

  if (current.seconds > MAX_RUN_SECONDS || ended(current, height)) finish(current, height, 0)
}

// Whether an impulse run is over. It does not wait for the player to stand still: no pad fires during a run, so a
// player who walked on after landing would find the next pad dead.
function ended(current: Run, height: number): boolean {
  if (current.pad.test === 'knockback') {
    return current.seconds > KNOCKBACK_SECONDS || (current.seconds > 0.5 && current.stillFor > 0.4)
  }
  const landed = height < LANDED_HEIGHT
  // thrown up: over on landing. Never left the ground, as the push was not applied: over after a moment
  return current.peak > AIRBORNE_HEIGHT ? landed : landed && current.seconds > NOT_PUSHED_SECONDS
}

function finish(current: Run, endHeight: number, endVerticalSpeed: number) {
  const result: Result = {
    peak: current.peak,
    distance: current.distance,
    seconds: current.seconds,
    endHeight,
    endVerticalSpeed
  }
  results[resultKey(current.pad.test, current.pad.style)] = result
  // one JSON line per run, for a script or an agent reading the console
  console.log(
    'physics-push-result ' + JSON.stringify({ test: current.pad.test, style: current.pad.style, ...round(result) })
  )
  status.text = `Done: ${LABELS[current.pad.test]} (${current.pad.style})`
  run = undefined
}

function round(result: Result): Result {
  const r = (value: number) => Math.round(value * 100) / 100
  return {
    peak: r(result.peak),
    distance: r(result.distance),
    seconds: r(result.seconds),
    endHeight: r(result.endHeight),
    endVerticalSpeed: r(result.endVerticalSpeed)
  }
}

/** Stop whatever is running and drop any force still applied. */
export function abortRun() {
  Physics.removeForceFromPlayer(forceSource)
  run = undefined
  status.text = 'Step on a pad'
}
