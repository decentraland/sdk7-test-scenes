import { sym } from '../../htn-planner/htn/atom'
import { HTN_IR_VERSION, type BranchIR, type DomainIR } from '../../htn-planner/htn/ir'
import { PlanRunner } from '../../htn-planner/htn/planner'
import { WorldState } from '../../htn-planner/htn/world-state'
import type { Navigator, Point } from '../../navmesh/types'
import { findGridRepair } from './grid-repair'
import { createMoveAction, createRepairPlanner, type RepairMethod, type RepairMode, type RepairPlanner } from './move-action'
import type { Blockout, BlockReason, Box, MoveResult } from './movement'
import type { RepairQueue } from './repair-queue'
import { findVectorRepair } from './vector-repair'

export const scenarios = ['doorway', 'door-closes', 'target-upstairs', 'both-blocked', 'thin-wall-detour', 'stall-recovery'] as const
export type Scenario = typeof scenarios[number]
export const demoRuns = scenarios.flatMap((scenario): { scenario: Scenario; mode: RepairMode | 'off' }[] =>
  scenario === 'thin-wall-detour' ? [{ scenario, mode: 'off' }, { scenario, mode: 'grid' }, { scenario, mode: 'vector' }] :
    [{ scenario, mode: 'grid' }])
type Target = 'primary' | 'fallback'
type Outcome = 'working' | 'arrived' | 'stopped'
export type DemoEvent =
  | { kind: 'start'; target: Target }
  | { kind: 'repair-queued'; target: Target; reason: BlockReason }
  | { kind: 'repair'; target: Target; method: RepairMethod; reason: BlockReason }
  | { kind: 'blocked'; target: Target; reason: BlockReason }
  | { kind: 'arrived'; target: Target }
  | { kind: 'stop' }

export const tickSeconds = 0.05
const start: Point = [7.5, 0, 2.1]
const fieldStart: Point = [6.8, 0, 9.1]
const fieldGoal: Point = [9.4, 0, 9.1]
const fallback: Point = [5.4, 0, 5.85]
const upstairs: Point = [3.9, 2.2, 11.5]
export const door: Box = { min: [6.9, 0, 7.02], max: [8.1, 2.2, 7.18] }
export const backupBlocker: Box = { min: [5.25, 0, 5.7], max: [5.55, 2.2, 6] }
export const thinWall: Box = { min: [8.11, 0, 8.35], max: [8.26, 2.2, 9.45] }
const repairByMode = {
  grid: createRepairPlanner('grid', findGridRepair),
  vector: createRepairPlanner('vector', findVectorRepair),
  off: null
}

export function repairForMode(mode: RepairMode | 'off'): RepairPlanner | null {
  return repairByMode[mode]
}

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

export function createNavigationDemo(navigation: Navigator, layout: Blockout, scenario: Scenario, queue: RepairQueue,
  repair: RepairPlanner | null = repairByMode.grid) {
  const inField = scenario === 'thin-wall-detour' || scenario === 'stall-recovery'
  const goals = { primary: scenario === 'target-upstairs' ? upstairs : inField ? fieldGoal : [7.5, 0, 9] as const, fallback }
  const world = new WorldState()
  world.add('primary_available')
  world.add('fallback_available')
  const planner = new PlanRunner(domain, world, { defaultTopLevel: 'reach_position' })
  const obstacles = [...layout.boxes]
  let position = inField ? fieldStart : start
  let outcome: Outcome = 'working'
  let active: { target: Target; action: ReturnType<typeof createMoveAction> } | undefined
  let gateClosed = false
  let wallAdded = false
  let ticks = 0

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
    state: () => ({ position, outcome, gateClosed, wallAdded, obstacles: obstacles.slice() }),
    tick(): DemoEvent[] {
      const events: DemoEvent[] = []
      if (outcome !== 'working') return events
      ticks++
      if (scenario === 'thin-wall-detour' && !wallAdded && position[0] >= 7.1) {
        wallAdded = true
        obstacles.push(thinWall)
      }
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
        active = { target, action: createMoveAction(navigation, layout, position, goals[target], repair, queue) }
      }

      // Simulate a body driver that declines otherwise clear commands for 0.6 s.
      const acceptMove = scenario === 'stall-recovery' ? () => ticks > 12 : undefined
      const step = active.action.advance(tickSeconds, obstacles, acceptMove)
      position = step.position
      if (step.repairQueued) events.push({ kind: 'repair-queued', target: active.target, reason: step.repairQueued })
      if (step.repair) events.push({ kind: 'repair', target: active.target, ...step.repair })
      if (step.result.status === 'blocked' || step.result.status === 'arrived') {
        finish(active.target, step.result, events)
        active = undefined
      }
      return events
    }
  }
}
