import { ColliderLayer, engine, MeshCollider, Transform, type Entity } from '@dcl/sdk/ecs'
import type { StaticBox, Vec3 } from './index'

/** Project a scene-root SDK box in metres into the mover's coordinate frame. */
export function readSdkBoxCollider(entity: Entity, origin: Vec3): (StaticBox & { id: Entity }) | undefined {
  const collider = MeshCollider.getOrNull(entity)
  const transform = Transform.getOrNull(entity)
  const collisionMask = collider?.collisionMask ?? (ColliderLayer.CL_POINTER | ColliderLayer.CL_PHYSICS)
  if (!collider?.mesh || !transform || !(collisionMask & ColliderLayer.CL_PHYSICS)) return undefined

  const { position, scale, rotation, parent } = transform
  if (collider.mesh.$case !== 'box' || (parent && parent !== engine.RootEntity)) {
    throw new Error(`Mover collider ${entity} must be a scene-root SDK box`)
  }
  const norm = Math.hypot(rotation.x, rotation.y, rotation.z, rotation.w)
  if (!Number.isFinite(norm) || norm === 0 || Math.hypot(rotation.x, rotation.z) > norm * 1e-6) {
    throw new Error(`Mover collider ${entity} must rotate around Y only`)
  }

  const x = position.x - origin[0], y = position.y - origin[1], z = position.z - origin[2]
  const hx = Math.abs(scale.x) / 2, hy = Math.abs(scale.y) / 2, hz = Math.abs(scale.z) / 2
  return {
    id: entity,
    min: [x - hx, y - hy, z - hz],
    max: [x + hx, y + hy, z + hz],
    // The mover's XZ rotation has the opposite sign to SDK yaw.
    yaw: -Math.atan2(2 * (rotation.y / norm) * (rotation.w / norm), 1 - 2 * (rotation.y / norm) ** 2)
  }
}
