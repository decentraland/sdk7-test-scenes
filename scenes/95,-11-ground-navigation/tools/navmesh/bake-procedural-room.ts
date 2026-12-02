import { NAVIGATION_BAKE } from '../../src/navmesh/geometry'
import { bakeNavcatMesh } from '../../src/navigation'
import { AGENT_RADII, ROOM_SLABS, slabSurface, type Profile } from '../../src/procedural/layout'

export function bakeRoom(profile: Profile) {
  return bakeNavcatMesh(ROOM_SLABS.map(slabSurface), { ...NAVIGATION_BAKE, radius: AGENT_RADII[profile] })
}
