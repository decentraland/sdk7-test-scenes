import { Billboard, engine, Material, MeshRenderer, TextShape, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { Point } from '../navmesh/types'
import type { LiveRecipe } from '../recipes/types'
import { segmentPose, slabPose } from './drawing'
import type { Profile, Slab } from './layout'
import references from './native-replays'
import { distance } from './routes'

type PlanarCase = { id: string; start: Point; goal: Point; funnel: Point[]; shortcut: Point[]; polyanya: Point[] }
type IslandCase = {
  seed: number; profile: Profile; gatePortal: string
  open: { points: Point[]; portals: string[] }; closed: { points: Point[]; portals: string[] }
}

export type NativeReplays = {
  slabs: Slab[]
  rounds: { label: string; slabs: Slab[]; start: Point; goal: Point }[]
  planar: PlanarCase[]
  islands: IslandCase[]
}

const base = Color4.fromHexString('#495982')
const cyan = Color4.fromHexString('#62dff9')
const yellow = Color4.fromHexString('#ffd071')
const violet = Color4.fromHexString('#ec83fe')

export const nativeReferenceTest: LiveRecipe = {
  id: 'procedural-native-references',
  label: 'Polyanya and landmass replays',
  mount(report, setActions) {
    const entities: Entity[] = []
    let islands = false
    let index = 0
    const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)
    function entity(position: Point, scale: Point, rotation = Quaternion.Identity()) {
      const id = engine.addEntity()
      entities.push(id)
      Transform.create(id, { position: vec(position), scale: vec(scale), rotation })
      return id
    }
    function box(position: Point, scale: Point, color: Color4, rotation?: Quaternion) {
      const id = entity(position, scale, rotation)
      MeshRenderer.setBox(id)
      Material.setBasicMaterial(id, { diffuseColor: color })
    }
    function drawSlabs(slabs: readonly Slab[]) {
      for (const slab of slabs) {
        const { position, scale, rotation } = slabPose(slab)
        box(position, scale, slab.gate ? violet : base, rotation)
      }
    }
    function trace(points: Point[], color: Color4, height: number) {
      for (let i = 1; i < points.length; i++) {
        const pose = segmentPose(points[i - 1], points[i], height)
        if (pose) box(pose.position, pose.scale, color, pose.rotation)
      }
    }
    function length(points: Point[]) {
      return points.length ? points.slice(1).reduce((total, point, i) => total + distance(points[i], point), 0).toFixed(2) + ' m' : 'unreachable'
    }
    function endpoints(start: Point, goal: Point) {
      for (const [point, color] of [[start, Color4.White()], [goal, Color4.Green()]] as const) {
        box([point[0], point[1] + .16, point[2]], [.24, .32, .24], color)
      }
    }
    function clear() {
      for (const id of entities.splice(0)) engine.removeEntity(id)
    }
    function show() {
      clear()
      let title: string
      let detail: string
      let worldText: string
      if (islands) {
        const row = references.islands[index]
        const round = references.rounds[row.seed]
        title = round.label + ' · ' + row.profile
        detail = 'Open ' + length(row.open.points) + ' · closed ' + length(row.closed.points)
        worldText = 'Cyan · open\nGold · closed'
        drawSlabs(round.slabs)
        endpoints(round.start, round.goal)
        trace(row.open.points, cyan, .08)
        trace(row.closed.points, yellow, .16)
      } else {
        const row = references.planar[index]
        title = row.id
        detail = 'Funnel ' + length(row.funnel) + ' · Polyanya ' + length(row.polyanya)
        worldText = 'Cyan · A* + funnel\nPink · navcat shortcut ' + length(row.shortcut) + '\nGold · Polyanya'
        drawSlabs(references.slabs)
        endpoints(row.start, row.goal)
        trace(row.funnel, cyan, .07)
        trace(row.shortcut, violet, .16)
        trace(row.polyanya, yellow, .25)
      }
      const label = entity([8, 2, 1.7], [1, 1, 1])
      Billboard.create(label)
      TextShape.create(label, { text: title + '\nRecorded routes\n' + worldText, fontSize: 2 })
      setActions([
        { label: islands ? 'Replay · landmass' : 'Replay · Polyanya', run: () => { islands = !islands; index = 0; show() } },
        { label: 'Next replay', run: () => {
          index = (index + 1) % (islands ? references.islands.length : references.planar.length)
          show()
        } }
      ])
      report({ status: 'pass', detail: title + '\nRecorded routes · ' + detail })
    }
    show()
    return clear
  }
}
