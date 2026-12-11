import {
  Billboard,
  BillboardMode,
  EasingFunction,
  engine,
  Entity,
  Material,
  MeshCollider,
  MeshRenderer,
  TextShape,
  Transform,
  Tween
} from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import {
  PLATFORM_SWITCHES_X,
  PLATFORM_HORIZONTAL_X,
  PLATFORM_LIFT_X,
  PLATFORM_SIZE,
  PLATFORM_THICKNESS,
  PLATFORM_TOP,
  PLATFORM_TURNS_EAST_X,
  PLATFORM_TURNS_WEST_X,
  PLATFORMS_Z_MIN
} from './layout'

/**
 * A point on a platform's path: `x`, `z` and the height `y` of its top above its lowest stop. `speed` (m/s) is how
 * fast the platform comes here from the previous point; `hold` is how many seconds it stays once here.
 */
type Stop = { x: number; y: number; z: number; speed?: number; hold?: number }

type Leg = { from: Vector3; to: Vector3; ms: number }

type Platform = { entity: Entity; legs: Leg[]; cycleMs: number; current: number }

/**
 * `pingPong` runs the path to its end and back the same way, each leg at the speed it has forwards; otherwise the
 * last stop must be the first, closing a loop. The sign stands 2 m south of the first stop, `signY` up; neighbouring
 * lanes alternate heights so their signs do not overlap.
 */
type PlatformSpec = {
  name: string
  detail: string
  signY: number
  color: Color4
  stops: Stop[]
  pingPong: boolean
}

// The point is the centre of the top face; the box centre is half its thickness lower.
function centre(stop: Stop): Vector3 {
  return Vector3.create(stop.x, PLATFORM_TOP + stop.y - PLATFORM_THICKNESS / 2, stop.z)
}

function legs(stops: Stop[], pingPong: boolean): Leg[] {
  const out: Leg[] = []
  const hold = (stop: Stop) => {
    if (stop.hold) out.push({ from: centre(stop), to: centre(stop), ms: stop.hold * 1000 })
  }
  const move = (a: Stop, b: Stop, speed: number) => {
    const from = centre(a)
    const to = centre(b)
    out.push({ from, to, ms: (Vector3.distance(from, to) / speed) * 1000 })
  }
  hold(stops[0])
  for (let i = 1; i < stops.length; i++) {
    move(stops[i - 1], stops[i], stops[i].speed ?? 1)
    hold(stops[i])
  }
  if (pingPong) {
    for (let i = stops.length - 1; i > 0; i--) {
      move(stops[i], stops[i - 1], stops[i].speed ?? 1)
      // The first stop's hold starts the next cycle.
      if (i > 1) hold(stops[i - 1])
    }
  }
  return out
}

const WALK = 1.5
const PACE = 2
const JOG = 4
const RUN = 5

const PLATFORMS: PlatformSpec[] = [
  {
    name: 'HORIZONTAL',
    detail: `20 m north and back\n${PACE} m/s, 1 s stops`,
    color: Color4.create(0.3, 0.75, 0.75, 1),
    signY: 2,
    pingPong: true,
    stops: [
      { x: PLATFORM_HORIZONTAL_X, y: 0, z: PLATFORMS_Z_MIN, hold: 1 },
      { x: PLATFORM_HORIZONTAL_X, y: 0, z: PLATFORMS_Z_MIN + 20, speed: PACE, hold: 1 }
    ]
  },
  {
    name: 'LIFT',
    detail: `6 m up and down\n${WALK} m/s, 2 s at the bottom`,
    color: Color4.create(0.4, 0.6, 0.95, 1),
    signY: 4.5,
    pingPong: true,
    stops: [
      { x: PLATFORM_LIFT_X, y: 0, z: PLATFORMS_Z_MIN, hold: 2 },
      { x: PLATFORM_LIFT_X, y: 6, z: PLATFORMS_Z_MIN, speed: WALK, hold: 1 }
    ]
  },
  {
    name: 'DIAGONAL',
    detail: `45° north, 6 m rise\n${PACE} m/s, 2 s at the bottom`,
    color: Color4.create(0.6, 0.45, 0.9, 1),
    signY: 4.5,
    pingPong: true,
    stops: [
      { x: PLATFORM_LIFT_X, y: 0, z: PLATFORMS_Z_MIN + 6, hold: 2 },
      { x: PLATFORM_LIFT_X, y: 6, z: PLATFORMS_Z_MIN + 12, speed: PACE, hold: 1 }
    ]
  },
  {
    // Every switch between vertical, sideways (north or south) and 45° legs. Going north covers up and down into
    // sideways, sideways into either diagonal and up and down into either diagonal; coming back south runs each
    // switch in reverse (up -> sideways becomes sideways -> down), so every ordered pair of leg kinds occurs. The 1 s
    // holds sit at corners whose switches also occur elsewhere without a stop. Rows: metres north, metres up, hold
    // seconds.
    name: 'SWITCHES',
    detail: `vertical, side, 45° legs\n3 m each, ${PACE} m/s, 1 s holds\nnorth, then back`,
    color: Color4.create(0.95, 0.55, 0.2, 1),
    signY: 2,
    pingPong: true,
    stops: (
      [
        [0, 0, 2], // start and end of the loop
        [0, 3, 0], // up -> side
        [3, 3, 1], // side -> down
        [3, 0, 0], // down -> side
        [6, 0, 0], // side -> diagonal up
        [9, 3, 1], // diagonal up -> up
        [9, 6, 0], // up -> diagonal down
        [12, 3, 0], // diagonal down -> down
        [12, 0, 0], // down -> diagonal up
        [15, 3, 1], // diagonal up -> side
        [18, 3, 0], // side -> diagonal down
        [21, 0, 0], // diagonal down -> up
        [21, 3, 0], // up -> diagonal up
        [24, 6, 1], // diagonal up -> down
        [24, 3, 0], // down -> diagonal down
        [27, 0, 2] // turn back south
      ] as const
    ).map(([along, y, hold], i) => ({
      x: PLATFORM_SWITCHES_X,
      y,
      z: PLATFORMS_Z_MIN + along,
      speed: i === 0 ? undefined : PACE,
      hold
    }))
  },
  {
    // A flat loop: turns, speed changes, a stop and a reversal without one.
    name: 'TURNS',
    detail: `m/s: N ${WALK}, E ${WALK}, N ${JOG}\nstop 2 s, W ${PACE}, N 3\nreverse: S 3, then S ${RUN}`,
    color: Color4.create(0.85, 0.35, 0.6, 1),
    signY: 4.5,
    pingPong: false,
    stops: [
      { x: PLATFORM_TURNS_WEST_X, y: 0, z: PLATFORMS_Z_MIN, hold: 2 },
      { x: PLATFORM_TURNS_WEST_X, y: 0, z: PLATFORMS_Z_MIN + 12, speed: WALK },
      { x: PLATFORM_TURNS_EAST_X, y: 0, z: PLATFORMS_Z_MIN + 12, speed: WALK },
      { x: PLATFORM_TURNS_EAST_X, y: 0, z: PLATFORMS_Z_MIN + 24, speed: JOG, hold: 2 },
      { x: PLATFORM_TURNS_WEST_X, y: 0, z: PLATFORMS_Z_MIN + 24, speed: PACE },
      { x: PLATFORM_TURNS_WEST_X, y: 0, z: PLATFORMS_Z_MIN + 30, speed: 3 },
      { x: PLATFORM_TURNS_WEST_X, y: 0, z: PLATFORMS_Z_MIN + 18, speed: 3 },
      { x: PLATFORM_TURNS_WEST_X, y: 0, z: PLATFORMS_Z_MIN, speed: RUN }
    ]
  }
]

function sign(x: number, y: number, z: number, text: string, fontSize: number) {
  const e = engine.addEntity()
  Transform.create(e, { position: Vector3.create(x, y, z) })
  TextShape.create(e, {
    text,
    fontSize,
    textColor: Color4.White(),
    outlineWidth: 0.1,
    outlineColor: Color3.Black()
  })
  Billboard.create(e, { billboardMode: BillboardMode.BM_Y })
}

/**
 * The leg the platform is on at `now` and how far into it. The phase comes from the wall clock, so every client puts
 * a platform in the same place and a remote avatar riding it stays on it.
 */
function legAt(platform: Platform, now: number): { index: number; progress: number } {
  let t = now % platform.cycleMs
  let index = 0
  while (index < platform.legs.length - 1 && t >= platform.legs[index].ms) {
    t -= platform.legs[index].ms
    index++
  }
  return { index, progress: Math.min(t / platform.legs[index].ms, 1) }
}

/**
 * Each leg is one linear Move tween, started part-way through when the scene joins mid-leg, so the explorer moves the
 * platform smoothly between scene ticks; the system starts the next leg on the wall clock.
 */
function platformSystem(platforms: Platform[]) {
  return () => {
    const now = Date.now()
    for (const platform of platforms) {
      const { index, progress } = legAt(platform, now)
      if (index === platform.current) continue
      platform.current = index
      const leg = platform.legs[index]
      Tween.createOrReplace(platform.entity, {
        mode: Tween.Mode.Move({ start: leg.from, end: leg.to }),
        duration: leg.ms,
        easingFunction: EasingFunction.EF_LINEAR,
        currentTime: progress,
        playing: true
      })
    }
  }
}

/** Moving platforms east of the ledges, each with a sign 2 m south of its first stop. */
export function createPlatforms() {
  const platforms: Platform[] = []
  for (const spec of PLATFORMS) {
    const entity = engine.addEntity()
    const legList = legs(spec.stops, spec.pingPong)
    Transform.create(entity, {
      position: legList[0].from,
      scale: Vector3.create(PLATFORM_SIZE, PLATFORM_THICKNESS, PLATFORM_SIZE)
    })
    MeshRenderer.setBox(entity)
    MeshCollider.setBox(entity)
    Material.setPbrMaterial(entity, { albedoColor: spec.color, roughness: 1, metallic: 0 })
    platforms.push({ entity, legs: legList, cycleMs: legList.reduce((sum, leg) => sum + leg.ms, 0), current: -1 })

    const first = spec.stops[0]
    sign(first.x, spec.signY + 1.2, first.z - 2, spec.name, 8)
    sign(first.x, spec.signY, first.z - 2, spec.detail, 3)
  }
  sign((PLATFORM_HORIZONTAL_X + PLATFORM_TURNS_EAST_X) / 2, 14, PLATFORMS_Z_MIN + 15, 'MOVING PLATFORMS', 16)
  engine.addSystem(platformSystem(platforms))
}
