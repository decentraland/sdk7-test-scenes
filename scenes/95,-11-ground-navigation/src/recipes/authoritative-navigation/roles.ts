import type { Navigator, Point } from '../../navmesh/types'
import { tickSeconds } from './demo'
import { followRoute, horizontalDistance, requestRoute, type Blockout } from './movement'
import { createRepairQueue, type RepairJob } from './repair-queue'

export type RolePolicy = 'continuous' | 'region'
type Slot = { id: string; goal: Point }
type Assignment = {
  slot: Slot; version: number; tick: number
  job?: RepairJob<ReturnType<typeof requestRoute>>
  follower?: ReturnType<typeof followRoute>
  arrived: boolean
}
type Member = { id: string; position: Point; assignment?: Assignment }
type RoleEvent = {
  kind: 'assigned' | 'stale' | 'cancelled' | 'route' | 'arrived' | 'member-left'
  tick: number; member: string; slot: string; version: number
}

const starts: readonly Point[] = [[2.3, 0, 2.2], [12.4, 0, 2.1]]
function focusAt(tick: number) {
  return tick < 16 ? 6.85 + (tick % 2 ? .12 : -.12) : tick < 24 ? 8.6 + (tick % 2 ? .1 : -.1) : 8.6
}

function slotGoals(anchor: number, leftClosed: boolean): Slot[] {
  return [
    ...(leftClosed ? [] : [{ id: 'left', goal: [anchor - 2.8, 0, 5.65] as Point }]),
    { id: 'right', goal: [anchor + 2.8, 0, 5.65] },
    { id: 'rear', goal: [anchor + .9, 0, 2.7] }
  ]
}

export function runRoleRecipe(navigation: Navigator, layout: Blockout, policy: RolePolicy, now?: () => number) {
  const queue = createRepairQueue({ maxPerTick: 1 }, now)
  const members: Member[] = starts.map((position, index) => ({ id: index === 0 ? 'alpha' : 'beta', position }))
  const events: RoleEvent[] = []
  const frames: { points: Point[]; slots: Slot[] }[] = []
  let region = 'west', key = '', version = 0, replans = 0, queries = 0, peakPending = 0, longestResponse = 0
  let slots: Slot[] = []

  function revoke(member: Member, tick: number) {
    const assignment = member.assignment
    member.assignment = undefined
    const state = assignment?.job?.read()
    if (!assignment || !state) return
    if (state.status === 'pending') assignment.job?.cancel()
    events.push({ kind: state.status === 'ready' ? 'stale' : 'cancelled', tick,
      member: member.id, slot: assignment.slot.id, version: assignment.version })
  }

  for (let tick = 0; tick < 100; tick++) {
    const focus = focusAt(tick)
    if (region === 'west' && focus > 7.8) region = 'east'
    if (region === 'east' && focus < 7.2) region = 'west'
    const anchor = policy === 'continuous' ? focus : region === 'west' ? 6.8 : 8.6
    const leftClosed = tick >= 26
    if (tick === 34) {
      const leaving = members.pop()
      if (leaving) {
        const { slot, version } = leaving.assignment ?? { slot: { id: '' }, version: 0 }
        events.push({ kind: 'member-left', tick, member: leaving.id, slot: slot.id, version })
        revoke(leaving, tick)
      }
    }
    const nextKey = `${anchor}|${leftClosed}|${members.map(({ id }) => id).join(',')}`
    if (nextKey !== key) {
      key = nextKey
      replans++
      slots = slotGoals(anchor, leftClosed)
      const available = new Set(slots)
      // Preserve valid slot owners. Assign vacant slots deterministically by distance.
      for (const { assignment } of members) {
        const keep = slots.find(({ id }) => id === assignment?.slot.id)
        if (keep && assignment && horizontalDistance(keep.goal, assignment.slot.goal) === 0) available.delete(keep)
      }
      for (const member of members) {
        const keep = slots.find(({ id }) => id === member.assignment?.slot.id)
        if (keep && member.assignment && horizontalDistance(keep.goal, member.assignment.slot.goal) === 0) continue
        revoke(member, tick)
        const slot = [...available].sort((a, b) => horizontalDistance(member.position, a.goal) -
          horizontalDistance(member.position, b.goal))[0]
        if (!slot) continue
        available.delete(slot)
        member.assignment = { slot, version: ++version, tick, arrived: false }
        events.push({ kind: 'assigned', tick, member: member.id, slot: slot.id, version })
      }
    }

    for (const member of members) {
      const assignment = member.assignment
      if (!assignment || assignment.arrived) continue
      const { slot, version } = assignment
      if (assignment.follower) {
        const step = assignment.follower.advance(tickSeconds, layout.boxes)
        member.position = step.position
        if (step.result.status === 'blocked') throw new Error('Role fixture path blocked during movement.')
        if (step.result.status === 'arrived') {
          assignment.arrived = true
          events.push({ kind: 'arrived', tick, member: member.id, slot: slot.id, version })
        }
        continue
      }
      if (!assignment.job) {
        const from = member.position
        assignment.job = queue.enqueue(() => {
          queries++
          return requestRoute(navigation, layout.floor, from, slot.goal)
        })
        continue
      }
      const result = assignment.job.read()
      if (result.status === 'pending') continue
      if (result.status !== 'ready' || 'status' in result.value) throw new Error('Role fixture has no complete route.')
      assignment.follower = followRoute(layout, result.value.points, member.position)
      assignment.job = undefined
      longestResponse = Math.max(longestResponse, tick - assignment.tick)
      events.push({ kind: 'route', tick, member: member.id, slot: slot.id, version })
    }
    peakPending = Math.max(peakPending, queue.pending)
    if (queue.pending) queue.drain()
    frames.push({ points: members.map(({ position }) => position), slots })
    if (tick >= 34 && members.every(({ assignment }) => assignment?.arrived)) break
  }
  return {
    policy, events, frames, replans, queries, peakPending, longestResponse,
    stale: events.filter(({ kind }) => kind === 'stale').length,
    cancelled: events.filter(({ kind }) => kind === 'cancelled').length,
    arrived: members.filter(({ assignment }) => assignment?.arrived).map(({ id, position, assignment }) => ({
      id, position, slot: assignment?.slot.id
    }))
  }
}
