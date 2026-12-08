import creatorMeshes from '../generated/creator-scenario-meshes'
import { createNavcatNavigatorFromMesh } from '../navigation'
import type { Point } from '../navmesh/types'
import type { TraversalScenario, TraversalShape } from '../traversal/types'
import blockout from '../../tools/navmesh/blockout.json'
import { door, tickSeconds } from './authoritative-navigation/demo'
import type { Box } from './authoritative-navigation/movement'
import { runRoleRecipe } from './authoritative-navigation/roles'
import { angledBlocker, runRouteSample, sweepLayout, type SweepMode } from './authoritative-navigation/route-sweep'
import { runShelterRecipe, shelterObserver, shelterScreen, shelters } from './authoritative-navigation/shelter'
import { shape, showRun } from './recipe-gameplay-support'

const floor = shape('floor', 'surface', [7.5, -.12, 7.5], [15, .24, 15])
const boxShape = (id: string, { min, max, yaw }: Box): TraversalShape => ({
  ...shape(id, 'obstacle', [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2],
    [max[0] - min[0], max[1] - min[1], max[2] - min[2]]),
  yawDegrees: yaw === undefined ? undefined : -yaw * 180 / Math.PI
})
const marker = (id: string, [x, y, z]: Point, reserved = false) =>
  shape(id, reserved ? 'target' : 'guide', [x, y + .05, z], [.38, .1, .38])
const replayTick = (seconds: number, length: number) => Math.min(length - 1, Math.floor(seconds / tickSeconds))
const bots = (points: readonly Point[], radius: number) =>
  points.map((feet, index) => ({ id: 'npc-' + index, feet, radius, height: 1.6 }))
const blockoutShapes = [floor, ...blockout.boxes.map((box, index) => boxShape('box-' + index, box))]

export const creatorScenarioReplays: readonly TraversalScenario[] = [
  {
    id: 'reachable-shelter', label: 'Choose a reachable shelter', cases: [],
    variants: [{ id: 'reachable', label: 'Route checks and reservations' }, { id: 'nearest', label: 'Closest hidden point (control)' }],
    create(variant) {
      const run = runShelterRecipe(createNavcatNavigatorFromMesh(creatorMeshes.blockout), blockout)
      const nearest = variant === 'nearest'
      const length = nearest ? Math.max(...run.nearest.map(({ positions }) => positions.length)) : run.frames.length
      const passed = nearest ? run.nearest.some(({ result }) => result === 'blocked') :
        run.arrived.length === 2 && new Set(run.arrived.map(({ slot }) => slot)).size === 2 &&
          run.events.some(({ rejectedComplete }) => rejectedComplete) && run.events.some(({ kind }) => kind === 'revoke')
      return showRun(length * tickSeconds, passed, nearest
        ? run.nearest.map(({ slot, result }) => slot + ' ' + result).join(' · ')
        : `${run.arrived.length}/2 arrived · ${run.queries} queries · obsolete result discarded`, {}, (time) => {
        const tick = replayTick(time, length)
        const frame = run.frames[Math.min(tick, run.frames.length - 1)]
        const positions = nearest ? run.nearest.map(({ positions }) => positions[Math.min(tick, positions.length - 1)]) : frame.positions
        const reserved = nearest ? run.nearest.map(({ slot }) => slot) : frame.reserved
        return {
          phase: reserved.length ? 'Shelters: ' + reserved.join(', ') : 'Checking candidates',
          bots: bots(positions, blockout.settings.radius),
          shapes: [...blockoutShapes, boxShape('closed-door', door), boxShape('opaque-screen', shelterScreen),
            marker('observer', shelterObserver), ...shelters.map(({ id, point }) => marker(id, point, reserved.includes(id))),
            ...(frame.closed ? [boxShape('closed-shelter', frame.closed)] : [])]
        }
      })
    }
  },
  {
    id: 'stable-group-roles', label: 'Keep group roles stable', cases: [],
    variants: [{ id: 'region', label: 'Versioned goal regions' }, { id: 'continuous', label: 'Replan on every update' }],
    create(variant) {
      const run = runRoleRecipe(createNavcatNavigatorFromMesh(creatorMeshes.blockout), blockout,
        variant === 'continuous' ? 'continuous' : 'region')
      return showRun(run.frames.length * tickSeconds, run.arrived.length === 1,
        `${run.replans} replans · ${run.queries} queries · ${run.stale} obsolete results`, {}, (time) => {
          const tick = replayTick(time, run.frames.length)
          const frame = run.frames[tick]
          const visibleEvents = run.events.filter((candidate) => candidate.tick <= tick)
          const event = visibleEvents[visibleEvents.length - 1]
          return {
            phase: event ? `${event.member} · ${event.kind} · ${event.slot}` : 'Picking roles',
            bots: bots(frame.points, blockout.settings.radius),
            shapes: [...blockoutShapes, ...frame.slots.map(({ id, goal }) => marker(id, goal, true))]
          }
        })
    }
  },
  {
    id: 'seeded-route-sample', label: 'Inspect a seeded route trial', cases: [],
    variants: [{ id: 'queued-grid', label: 'Angled blocker · queued repair' }, { id: 'navmesh', label: 'Angled blocker · navcat only' },
      { id: 'checked-direct', label: 'Angled blocker · straight sweep' },
      { id: 'long-corridor', label: 'Nearby goal · long corridor' }, { id: 'disconnected', label: 'Disconnected goal' }],
    create(variant) {
      const disconnected = variant === 'disconnected'
      const mode: SweepMode = variant === 'checked-direct' || variant === 'navmesh' ? variant : 'queued-grid'
      const pair = disconnected ? 0 : variant === 'long-corridor' ? 29 : 30
      const run = runRouteSample(createNavcatNavigatorFromMesh(creatorMeshes.sweep), pair, mode)
      const expected = !disconnected && mode === 'queued-grid' ? 'arrived' : 'blocked'
      return showRun(run.positions.length * tickSeconds, expected === run.result,
        `Pair ${run.pair.id} · ${run.result}${run.reason ? ' · ' + run.reason : ''}`, {}, (time) => ({
          phase: disconnected ? 'Disconnected goal' : pair === 29 ? 'Rejoining the route around the wall' :
            'Testing movement past the angled box',
          bots: bots([run.positions[replayTick(time, run.positions.length)]], sweepLayout.settings.radius),
          shapes: [floor, ...sweepLayout.boxes.map((box, index) => boxShape('wall-' + index, box)),
            boxShape('angled-box', angledBlocker), marker('goal', run.pair.goal, true)]
        }))
    }
  }
]
