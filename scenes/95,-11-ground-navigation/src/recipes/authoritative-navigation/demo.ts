import { sym } from '../../htn-planner/htn/atom'
import { HTN_IR_VERSION, type BranchIR, type DomainIR } from '../../htn-planner/htn/ir'
import { PlanRunner } from '../../htn-planner/htn/planner'
import { WorldState } from '../../htn-planner/htn/world-state'
import type { Navigator, Point } from '../../navmesh/types'
import { followRoute, requestRoute, type Blockout, type BlockReason, type Box, type MoveResult } from './movement'

export const scenarios = ['doorway', 'door-closes', 'target-upstairs', 'both-blocked'] as const
export type Scenario = typeof scenarios[number]
type Target = 'primary' | 'fallback'
type Outcome = 'working' | 'arrived' | 'stopped'
export type DemoEvent =
  | { kind: 'start'; target: Target }
  | { kind: 'blocked'; target: Target; reason: BlockReason }
  | { kind: 'arrived'; target: Target }
  | { kind: 'stop' }

export const tickSeconds = 0.05
const start: Point = [7.5, 0, 2.1]
const fallback: Point = [5.4, 0, 5.85]
const upstairs: Point = [3.9, 2.2, 11.5]
export const door: Box = { min: [6.9, 0, 7.02], max: [8.1, 2.2, 7.18] }
export const backupBlocker: Box = { min: [5.25, 0, 5.7], max: [5.55, 2.2, 6] }

function tryTarget(target: Target): BranchIR {
  return {
    name: target,
    cond: { k: 'fact', name: `${target}_available`, args: [], once: true },
    vars: [],
    tasks: [{ k: 'prim', name: '!move_to', args: [{ k: 'lit', v: sym(target) }] }]
  }
}

const domain: DomainIR = {
  version: HTN_IR_VERSION, name: 'Authoritative navigation', axioms: [],
  topLevel: { reach_position: { 0: 0 } },
  facts: ['primary_available/0', 'fallback_available/0'], callterms: [],
  methods: [{
    id: 0, name: 'reach_position', domain: 'Authoritative navigation', arity: 0, params: [], topLevel: true,
    branches: [
      tryTarget('primary'), tryTarget('fallback'),
      { name: 'stop', cond: null, vars: [], tasks: [{ k: 'prim', name: '!stop', args: [] }] }
    ]
  }]
}

export function createNavigationDemo(navigation: Navigator, layout: Blockout, scenario: Scenario) {
  const goals = { primary: scenario === 'target-upstairs' ? upstairs : [7.5, 0, 9] as const, fallback }
  const world = new WorldState()
  world.add('primary_available')
  world.add('fallback_available')
  const planner = new PlanRunner(domain, world, { defaultTopLevel: 'reach_position' })
  const obstacles = [...layout.boxes]
  let position = start
  let outcome: Outcome = 'working'
  let active: { target: Target; follower: ReturnType<typeof followRoute> } | undefined
  let gateClosed = false

  function finish(target: Target, result: Exclude<MoveResult, { status: 'moving' }>, events: DemoEvent[]) {
    if (result.status === 'blocked') {
      events.push({ kind: 'blocked', target, reason: result.reason })
      world.removeWhere(`${target}_available`, 0, () => true)
      planner.clear()
      return
    }
    events.push({ kind: 'arrived', target })
    planner.complete()
    outcome = 'arrived'
  }

  return {
    state: () => ({ position, outcome, gateClosed, obstacles: obstacles.slice() }),
    tick(): DemoEvent[] {
      const events: DemoEvent[] = []
      if (outcome !== 'working') return events
      if ((scenario === 'door-closes' || scenario === 'both-blocked') && !gateClosed && position[2] >= 5.2) {
        gateClosed = true
        obstacles.push(door)
        if (scenario === 'both-blocked') obstacles.push(backupBlocker)
      }
      if (!active) {
        if (planner.plan() !== 'succeeded' || planner.resolve() !== 'ready') throw new Error('No navigation method.')
        const action = planner.current()
        if (action?.name === '!stop') {
          planner.complete()
          outcome = 'stopped'
          return [{ kind: 'stop' }]
        }
        const target = action?.args[0]?.v
        if (action?.name !== '!move_to' || (target !== 'primary' && target !== 'fallback')) {
          throw new Error('Unknown navigation action.')
        }
        events.push({ kind: 'start', target })
        const route = requestRoute(navigation, layout.floor, position, goals[target])
        if ('status' in route) {
          finish(target, route, events)
          return events
        }
        active = { target, follower: followRoute(layout, route.points, position) }
      }

      const step = active.follower.advance(tickSeconds, obstacles)
      position = step.position
      if (step.result.status !== 'moving') {
        finish(active.target, step.result, events)
        active = undefined
      }
      return events
    }
  }
}
