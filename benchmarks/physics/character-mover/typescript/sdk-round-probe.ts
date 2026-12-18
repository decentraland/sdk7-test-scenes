import { ColliderLayer, engine, GltfContainer, MeshCollider, MeshRenderer, Raycast, RaycastQueryType,
  RaycastResult, Transform, type Entity } from '@dcl/sdk/ecs'
import { checkRoundFixture, roundFixtures } from './round-fixtures.js'
import type { Vec3 } from './index.js'

const mask = ColliderLayer.CL_CUSTOM1

export function startRoundProbe(log: (record: object) => void, done: (count: number) => void) {
  let index = 0
  let timestamp = 0
  let elapsed = 0
  let obstacle: Entity
  let moved: ReturnType<typeof checkRoundFixture> | undefined
  let colliderRadius = 0
  const source = engine.addEntity()
  const marker = engine.addEntity()
  MeshRenderer.setCylinder(marker)
  const fixture = () => roundFixtures[index]

  function markerPosition([x, y, z]: Vec3) {
    return { x: 8 + x, y: 3 + y + fixture().moverHeight / 2, z: 8 + z }
  }

  function spawn() {
    const { id, kind, a, radius, feet, moverRadius, moverHeight } = fixture()
    obstacle = engine.addEntity()
    if (kind === 'sphere') {
      Transform.create(obstacle, { position: { x: 8 + a[0], y: 3 + a[1], z: 8 + a[2] },
        scale: { x: 2 * radius, y: 2 * radius, z: 2 * radius } })
      MeshRenderer.setSphere(obstacle)
      MeshCollider.setSphere(obstacle, mask)
    } else {
      Transform.create(obstacle, { position: { x: 8, y: 3, z: 8 } })
      GltfContainer.create(obstacle, { src: `models/${id}.gltf`, visibleMeshesCollisionMask: mask })
    }
    Transform.createOrReplace(marker, { position: markerPosition(feet),
      scale: { x: 2 * moverRadius, y: moverHeight, z: 2 * moverRadius } })
    elapsed = 0
    issueRay()
  }

  function issueRay() {
    const { a, b } = fixture()
    // Sample near one end so a capsule with the wrong axis cannot pass as a sphere.
    Transform.createOrReplace(source, { position: { x: 8 + 0.9 * a[0] + 0.1 * b[0],
      y: 3 + 0.9 * a[1] + 0.1 * b[1], z: 9 } })
    Raycast.createOrReplace(source, { direction: { $case: 'globalDirection', globalDirection: { x: 0, y: 0, z: -1 } },
      originOffset: { x: 0, y: 0, z: 0 }, continuous: false, maxDistance: 2,
      timestamp: ++timestamp, collisionMask: mask, queryType: RaycastQueryType.RQT_QUERY_ALL })
  }

  function stop() {
    engine.removeSystem(tick)
    engine.removeEntity(source)
    engine.removeEntity(marker)
  }

  function tick(dt: number) {
    const { id, radius, kind } = fixture()
    elapsed += dt
    const result = RaycastResult.getOrNull(source)
    try {
      if (moved) {
        const expected = markerPosition(moved.position)
        const actual = Transform.get(marker).position
        if (Math.hypot(expected.x - actual.x, expected.y - actual.y, expected.z - actual.z) > 1e-5) {
          throw new Error('SDK7 Transform did not retain the moved pose')
        }
        log({ id, kind, status: 'pass', colliderRadius, ...moved })
        moved = undefined
        engine.removeEntity(obstacle)
        index++
        if (index === roundFixtures.length) {
          stop()
          done(index)
        } else {
          spawn()
        }
        return
      }
      if (elapsed >= 10) throw new Error('SDK7 ray did not hit the scene collider at its expected radius')
      if (result?.timestamp !== timestamp) return
      const hit = result.hits.find(hit => hit.entityId === obstacle && hit.position &&
        Math.abs(hit.position.z - 8 - radius) < 0.01)
      if (!hit?.position) {
        issueRay()
        return
      }
      colliderRadius = hit.position.z - 8
      moved = checkRoundFixture(fixture())
      Transform.getMutable(marker).position = markerPosition(moved.position)
    } catch (error) {
      log({ id, status: 'fail', detail: String(error) })
      engine.removeEntity(obstacle)
      stop()
    }
  }

  spawn()
  engine.addSystem(tick)
}
