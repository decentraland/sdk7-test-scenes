import { Billboard, engine, Material, MeshRenderer, TextShape, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import type { StaticCollider, Vec3 } from '../character-mover/index'
import { createMoverExample, moverExamples } from '../character-mover/examples/run'
import { ground } from '../character-mover/examples/box-fixtures'
import type { LiveRecipe } from './types'

const actorColor = Color4.fromHexString('#65d5ed')
const obstacleColor = Color4.fromHexString('#af6173')
const vec = ([x, y, z]: Vec3) => Vector3.create(x, y, z)

export const box3dMoverExamples: LiveRecipe = {
  id: 'box3d-mover-examples',
  label: 'Box3D mover · test gallery',
  mount(report, setActions) {
    const entities: Entity[] = []
    let index = 0
    let suite = false
    let example = moverExamples[index]
    let simulation = createMoverExample(example)
    let actor: Entity
    let root: Entity
    let elapsed = 0
    let dwell: number | undefined

    function entity(position: Vec3, parent?: Entity) {
      const id = engine.addEntity()
      entities.push(id)
      Transform.create(id, { position: vec(position), parent })
      return id
    }

    function material(id: Entity, color: Color4) {
      Material.setBasicMaterial(id, { diffuseColor: color })
    }

    function sphere(center: Vec3, radius: number, color: Color4, parent: Entity) {
      const id = entity(center, parent)
      Transform.getMutable(id).scale = Vector3.create(2 * radius, 2 * radius, 2 * radius)
      MeshRenderer.setSphere(id)
      material(id, color)
    }

    function capsule(a: Vec3, b: Vec3, radius: number, color: Color4, parent: Entity) {
      sphere(a, radius, color, parent)
      const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const length = Math.hypot(x, y, z)
      if (length === 0) return
      sphere(b, radius, color, parent)
      const id = entity([a[0] + x / 2, a[1] + y / 2, a[2] + z / 2], parent)
      const transform = Transform.getMutable(id)
      transform.scale = Vector3.create(radius * 2, length, radius * 2)
      // Rotate the cylinder's +Y axis to the core segment.
      const qx = z / length
      const qz = -x / length
      const qw = 1 + y / length
      const qLength = Math.hypot(qx, qz, qw)
      transform.rotation = qLength > 1e-10
        ? { x: qx / qLength, y: 0, z: qz / qLength, w: qw / qLength }
        : { x: 1, y: 0, z: 0, w: 0 }
      MeshRenderer.setCylinder(id)
      material(id, color)
    }

    function geometry(shape: StaticCollider) {
      if ('kind' in shape) {
        if (shape.kind === 'sphere') sphere(shape.center, shape.radius, obstacleColor, root)
        else capsule(shape.a, shape.b, shape.radius, obstacleColor, root)
        return
      }
      const { min, max, yaw = 0 } = shape
      const id = entity([(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], root)
      const transform = Transform.getMutable(id)
      transform.scale = Vector3.create(max[0] - min[0], max[1] - min[1], max[2] - min[2])
      transform.rotation = { x: 0, y: -Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
      MeshRenderer.setBox(id)
      material(id, obstacleColor)
    }

    function clear() {
      for (const id of entities.splice(0).reverse()) engine.removeEntity(id)
    }

    function start(next: number, playSuite: boolean) {
      clear()
      index = (next + moverExamples.length) % moverExamples.length
      suite = playSuite
      example = moverExamples[index]
      simulation = createMoverExample(example)
      elapsed = 0
      dwell = undefined
      const onFloor = example.obstacles[0] === ground
      root = entity([7.5, onFloor ? 0.08 : 1.05, 8.5])
      if (!onFloor) Transform.getMutable(root).scale = Vector3.create(0.75, 0.75, 0.75)
      const floor = entity([8, 0.04, 8])
      Transform.getMutable(floor).scale = Vector3.create(14, 0.08, 14)
      MeshRenderer.setBox(floor)
      material(floor, Color4.fromHexString('#36445e'))
      for (const obstacle of example.obstacles) {
        if (obstacle !== ground) geometry(obstacle)
      }
      actor = entity(example.start, root)
      capsule([0, example.body.radius, 0], [0, example.body.height - example.body.radius, 0],
        example.body.radius, actorColor, actor)
      const label = entity([7.5, 3.65, 7])
      TextShape.create(label, { text: `${index + 1}/${moverExamples.length} · ${example.title}`, fontSize: 2 })
      Billboard.create(label)
    }

    function tick(dt: number) {
      if (dwell !== undefined) {
        if (suite && index + 1 < moverExamples.length) {
          dwell += dt
          if (dwell >= 0.7) start(index + 1, true)
        }
        return
      }
      elapsed += dt
      if (elapsed < 0.65) return
      elapsed = 0
      try {
        const frame = simulation.advance()
        Transform.getMutable(actor).position = vec(frame.position)
        if (!frame.done) return
        dwell = 0
        report({ status: 'pass',
          detail: `${index + 1}/${moverExamples.length} · ${example.title}\nResidual overlap ${(1000 * frame.maxOverlap).toFixed(2)} mm.`,
          metrics: { example: index + 1, total: moverExamples.length, maxOverlapMm: 1000 * frame.maxOverlap }
        })
      } catch (error) {
        suite = false
        dwell = 0
        report({ status: 'fail', detail: String(error) })
      }
    }

    setActions([
      { label: 'Previous test', run: () => start(index - 1, false) },
      { label: 'Next test', run: () => start(index + 1, false) },
      { label: `Run all ${moverExamples.length}`, run: () => start(0, true) }
    ])
    start(0, false)
    engine.addSystem(tick)
    return () => { engine.removeSystem(tick); clear() }
  }
}
