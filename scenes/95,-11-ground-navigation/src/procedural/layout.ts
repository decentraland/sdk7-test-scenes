import type { Point, Surface } from '../navmesh/types'

export const ROUND_SEEDS = [
  { label: 'Stair loop', startWest: false, secondWest: false, flipTop: false, special: 'none' },
  { label: 'Service ladder', startWest: true, secondWest: true, flipTop: true, special: 'ladder' },
  { label: 'Service lift', startWest: false, secondWest: false, flipTop: true, special: 'lift' },
  { label: 'Rotated rooms', startWest: true, secondWest: true, flipTop: false, special: 'drop' }
] as const

export const AGENT_RADII = { scout: .3, heavy: .55 } as const
export type Profile = keyof typeof AGENT_RADII
export type Deck = 0 | 1 | 2

export type Slab = {
  x0: number
  x1: number
  z0: number
  z1: number
  y0: number
  y1: number
  gate?: true
}

export type Room = { deck: Deck; rotated: boolean }
export type Anchor = { deck: Deck; point: Point }
export type Portal = {
  id: string
  kind: 'stairs' | 'ladder' | 'lift' | 'drop'
  from: Anchor
  to: Anchor
  waypoints: Point[]
  twoWay: boolean
  onlyScout?: true
}

export type Round = {
  seed: number
  rooms: Room[]
  portals: Portal[]
  slabs: Slab[]
  start: Anchor
  goal: Anchor
  isolated: Anchor
  gate: Slab
  gatePortal: string
}

export const ROOM_SLABS: readonly Slab[] = [
  { x0: -4, x1: 2, z0: -5, z1: 5, y0: 0, y1: 0 },
  { x0: 2, x1: 4, z0: -5, z1: 0, y0: 0, y1: 0 },
  { x0: 2, x1: 4, z0: 1, z1: 5, y0: 0, y1: 0 }
]

export function toWorld(room: Room, [x, y, z]: Point): Point {
  const sign = room.rotated ? -1 : 1
  return [8 + x * sign, room.deck * 3 + y, 8 + z * sign]
}

export function toRoom(room: Room, [x, y, z]: Point): Point {
  const sign = room.rotated ? -1 : 1
  return [(x - 8) * sign, y - room.deck * 3, (z - 8) * sign]
}

export function slabSurface(slab: Slab): Surface {
  const { x0, x1, z0, z1, y0, y1 } = slab
  return { vertices: [[x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]], triangles: [0, 1, 2, 0, 2, 3] }
}

export function roundSurfaces(round: Round, gateClosed = false): Surface[] {
  return round.slabs.filter((slab) => !(gateClosed && slab.gate)).map(slabSurface)
}

export function generateRound(seed: number): Round {
  const preset = ROUND_SEEDS[seed]
  if (!preset) throw new RangeError('Unknown procedural seed ' + seed)
  const rooms: Room[] = [
    { deck: 0, rotated: preset.startWest },
    { deck: 1, rotated: !preset.secondWest },
    { deck: 2, rotated: preset.flipTop }
  ]
  const slabs: Slab[] = rooms.flatMap((room) => ROOM_SLABS.map((slab) => {
    const [xa, y, za] = toWorld(room, [slab.x0, 0, slab.z0])
    const [xb, , zb] = toWorld(room, [slab.x1, 0, slab.z1])
    return { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb), y0: y, y1: y }
  }))
  const portals: Portal[] = []
  const gatePortal = preset.startWest ? 'stairs-0-west' : 'stairs-0-east'

  function stairs(lower: 0 | 1, upper: 1 | 2, west: boolean) {
    const id = 'stairs-' + lower + (west ? '-west' : '-east')
    const [x0, x1] = west ? [1.35, 4] : [12, 14.65]
    const x = (x0 + x1) / 2
    const y = lower * 3
    const fromX = west ? 5.05 : 10.95
    const nearY = y
    const farY = upper * 3
    const near: Anchor = { deck: lower, point: [fromX, nearY, 4.05] }
    const far: Anchor = { deck: upper, point: [fromX, farY, 11.95] }
    const rise = (z: number) => nearY + (farY - nearY) * (z - 5) / 6
    slabs.push({ x0, x1, z0: 3.1, z1: 5, y0: nearY, y1: nearY })
    slabs.push({ x0, x1, z0: 11, z1: 12.9, y0: farY, y1: farY })
    const ramp = (z0: number, z1: number): Slab => ({ x0, x1, z0, z1, y0: rise(z0), y1: rise(z1) })
    if (id === gatePortal) {
      slabs.push(ramp(5, 7.5), { ...ramp(7.5, 8.5), gate: true }, ramp(8.5, 11))
    } else {
      slabs.push(ramp(5, 11))
    }
    const waypoints: Point[] = [near.point, [x, nearY, 4.05], [x, nearY, 5], [x, farY, 11], [x, farY, 11.95], far.point]
    portals.push({ id, kind: 'stairs', from: near, to: far, waypoints, twoWay: true })
  }

  stairs(0, 1, true)
  stairs(0, 1, false)
  // Flights in the same lane climb in parallel so stacked stairs preserve headroom.
  stairs(1, 2, preset.secondWest)
  if (seed === 0) stairs(1, 2, !preset.secondWest)

  if (preset.special !== 'none') {
    const drop = preset.special === 'drop'
    const [x0, x1, z0, z1] = drop ? [5, 7.5, 13, 15.4] : [9.25, 11.75, .6, 3]
    const x = (x0 + x1) / 2
    const z = (z0 + z1) / 2
    const from: Anchor = { deck: drop ? 2 : 1, point: [x, drop ? 6 : 3, drop ? 12.1 : 3.9] }
    const to: Anchor = { deck: drop ? 1 : 2, point: [x, drop ? 3 : 6, drop ? 12.1 : 3.9] }
    // These ledges attach to the room but leave the shaft open, except for
    // the receiving pad of the one-way drop.
    for (const y of [3, 6]) {
      const inner = drop ? 13 : 3
      // Keep the upper landing out of the largest lift rider's swept capsule.
      const outer = drop ? (y === 3 ? z1 : z - AGENT_RADII.heavy - .05)
        : preset.special === 'lift' && y === 6 ? z + AGENT_RADII.heavy + .05 : 2.25
      slabs.push({ x0, x1, z0: Math.min(inner, outer), z1: Math.max(inner, outer), y0: y, y1: y })
    }
    portals.push({
      id: 'service-' + preset.special, kind: preset.special, from, to, twoWay: !drop,
      onlyScout: preset.special === 'ladder' ? true : undefined,
      waypoints: [from.point, [x, from.point[1], z], [x, to.point[1], z], to.point]
    })
  }

  // The upper shelf is real geometry, far enough from the main room to reject it.
  slabs.push({ x0: 4.4, x1: 7.2, z0: .35, z1: 1.85, y0: 6, y1: 6 })
  const gate = slabs.find((slab) => slab.gate)
  if (!gate) throw new Error('Procedural layout has no test gate.')
  return {
    seed, rooms, slabs, portals, gate, gatePortal,
    start: { deck: 0, point: [preset.startWest ? 5.6 : 10.4, 0, 4.05] },
    goal: { deck: 2, point: [preset.startWest ? 5.6 : 10.4, 6, 4.05] },
    isolated: { deck: 2, point: [5.8, 6, 1.1] }
  }
}
