import { Color4, Vector3 } from '@dcl/sdk/math'
import { engine, Material, MeshRenderer, TextShape, Transform } from '@dcl/sdk/ecs'

/**
 * Spawn points with a `cameraTarget` (see scene.json). Landing on one turns the avatar and the
 * camera to face its target:
 *
 *  - "front" (the default) lands at (12, 0, 22) and faces the red pillar at (12, 1, 9): straight
 *    ahead, toward lower z.
 *  - "back" lands at (4, 0, 4) and faces the blue pillar at (4, 1, 20): the opposite way, toward
 *    higher z. Teleport to it with `/teleport 13 0 --spawn back`.
 *
 * Each landing spot is marked with a flat tile, and each target with a pillar and a label.
 */
export function main() {
  marker('front', Vector3.create(12, 0.05, 22), Vector3.create(1.5, 0.1, 1.5), Color4.Green())
  marker('back', Vector3.create(4, 0.05, 4), Vector3.create(1.5, 0.1, 1.5), Color4.Green())
  pillar('FRONT TARGET', Vector3.create(12, 1, 9), Color4.Red())
  pillar('BACK TARGET', Vector3.create(4, 1, 20), Color4.Blue())
}

function marker(label: string, position: Vector3, scale: Vector3, color: Color4) {
  const tile = engine.addEntity()
  Transform.create(tile, { position, scale })
  MeshRenderer.setBox(tile)
  Material.setPbrMaterial(tile, { albedoColor: color })
  const text = engine.addEntity()
  Transform.create(text, { position: Vector3.create(position.x, 0.6, position.z) })
  TextShape.create(text, { text: `${label} spawn`, fontSize: 2 })
}

function pillar(label: string, position: Vector3, color: Color4) {
  const body = engine.addEntity()
  Transform.create(body, { position: Vector3.create(position.x, 2, position.z), scale: Vector3.create(1, 4, 1) })
  MeshRenderer.setBox(body)
  Material.setPbrMaterial(body, { albedoColor: color })
  const text = engine.addEntity()
  Transform.create(text, { position: Vector3.create(position.x, 4.8, position.z) })
  TextShape.create(text, { text: label, fontSize: 3 })
}
