import { float, sym } from '../../../../96,-11-htn-planner/src/htn-planner/htn/atom'
import { HTN_IR_VERSION, type BranchIR, type CondIR, type DomainIR, type ExprIR } from '../../../../96,-11-htn-planner/src/htn-planner/htn/ir'
import { PlanRunner } from '../../../../96,-11-htn-planner/src/htn-planner/htn/planner'
import { WorldState } from '../../../../96,-11-htn-planner/src/htn-planner/htn/world-state'

export type Method = 'upper-direct' | 'helper-door' | 'ramp-bypass' | 'lower-drop' | 'wait'
export type Action = '!claim' | '!approach' | '!cross' | '!release' | '!walk-to-drop' | '!deliver' | '!wait'
export type PlanInputs = { upper: boolean; doorCost?: number; rampCost?: number; canDropBelow: boolean }
const slot = (index: number): ExprIR => ({ k: 'var', slot: index })
const cost = (way: string, value: ExprIR | { k: 'discard' }): CondIR =>
  ({ k: 'fact', name: 'cost', args: [{ k: 'lit', v: sym(way) }, value] })
const fact = (name: string): CondIR => ({ k: 'fact', name, args: [], once: true })
const run = (...actions: Action[]) => actions.map((name) => ({ k: 'prim' as const, name, args: [] }))
const walksToGoal = run('!walk-to-drop', '!deliver')

const alternatives: {
  name: Method
  cond: CondIR | null
  vars?: string[]
  steps: BranchIR['tasks']
}[] = [
  { name: 'upper-direct', cond: fact('upper'), steps: walksToGoal },
  {
    name: 'helper-door', vars: ['?door_cost', '?ramp_cost'],
    cond: { k: 'and', items: [cost('door', slot(0)), { k: 'or', items: [
      { k: 'not', item: cost('ramp', { k: 'discard' }) },
      { k: 'and', items: [cost('ramp', slot(1)), { k: 'cmp', op: '<=', a: slot(0), b: slot(1) }] }
    ] }] },
    steps: [...run('!claim', '!approach', '!cross', '!release'), ...walksToGoal]
  },
  { name: 'ramp-bypass', vars: ['?ramp_cost'], cond: cost('ramp', slot(0)), steps: [...run('!approach', '!cross'), ...walksToGoal] },
  { name: 'lower-drop', cond: fact('can_drop_below'), steps: walksToGoal },
  { name: 'wait', cond: null, steps: run('!wait') }
]

// A small linked domain literal keeps the recipe's alternatives in one file.
const domain: DomainIR = {
  version: HTN_IR_VERSION, name: 'Door delivery', axioms: [], topLevel: { deliver_crate: { 0: 0 } },
  facts: ['upper/0', 'cost/2', 'can_drop_below/0'], callterms: [],
  methods: [
    {
      id: 0, name: 'deliver_crate', domain: 'Door delivery', arity: 0, params: [], topLevel: true,
      branches: alternatives.map(({ name, cond, vars }, i) => ({
        name, cond, vars: vars ?? [], tasks: [{ k: 'method', method: i + 1, args: [] }]
      }))
    },
    ...alternatives.map(({ name, steps }, i) => ({
      id: i + 1, name, domain: 'Door delivery', arity: 0, params: [], topLevel: false,
      branches: [{
        name, cond: null, vars: [], tasks: [{ k: 'prim' as const, name: '!select', args: [{ k: 'lit' as const, v: sym(name) }] }, ...steps]
      }]
    }))
  ]
}

function isMethod(value: unknown): value is Method {
  return alternatives.some(({ name }) => name === value)
}

export function createDeliveryPlanner() {
  const world = new WorldState()
  const runner = new PlanRunner(domain, world, { defaultTopLevel: 'deliver_crate' })
  return {
    plan(inputs: PlanInputs) {
      world.removeWhere('upper', 0, () => true)
      world.removeWhere('can_drop_below', 0, () => true)
      world.removeWhere('cost', 2, () => true)
      if (inputs.upper) world.add('upper')
      if (inputs.canDropBelow) world.add('can_drop_below')
      if (inputs.doorCost !== undefined) world.add('cost', sym('door'), float(inputs.doorCost))
      if (inputs.rampCost !== undefined) world.add('cost', sym('ramp'), float(inputs.rampCost))
      if (runner.plan() !== 'succeeded' || runner.resolve() !== 'ready') throw new Error('Delivery decomposition failed.')
      const marker = runner.current()
      const selected = marker?.args[0]?.v
      if (marker?.name !== '!select' || !isMethod(selected)) throw new Error('Delivery method marker is missing.')
      runner.complete()
      return selected
    },
    current() {
      if (runner.resolve() !== 'ready') return
      return runner.current()?.name as Action | undefined
    },
    complete: () => runner.complete(),
    cancel: () => runner.clear()
  }
}
