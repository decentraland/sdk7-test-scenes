import { engine, Material, MeshRenderer, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import type { Point } from '../navmesh/types'
import type { LiveRecipe, LiveRecipeResult } from '../recipes/types'
import { segmentPose } from './drawing'
import type { Rect } from './clearance'
import { readDotsNavReplay } from './dotsnav-replay'
import replay from './dotsnav-width-replay'
import { openWidthMap, WIDTH_MODES } from './planar-width-navigation'
import {
  checkWidthRoute, widthLeaf, widthStart, WIDTH_BOUNDS, WIDTH_GOAL, WIDTH_ISLAND, WIDTH_MOVED, WIDTH_PROFILES,
  WIDTH_RADII, WIDTH_START, WIDTH_STEPS, type WidthProfile
} from './planar-width'

const labels = {
  portal: 'Authored portal', navcat: 'navcat full bake', detour: 'Detour full bake',
  tilecache: 'Detour TileCache', dotsnav: 'DotsNav / LCT replay'
}
const modes = [...WIDTH_MODES, 'dotsnav'] as const
const nativeRows = readDotsNavReplay(replay)
const colors = { scout: Color4.fromHexString('#62dff9'), heavy: Color4.fromHexString('#ffd071') }
const expected = [['short', 'short'], ['short', 'detour'], ['detour', 'detour'], ['short', 'short']]
const vec = ([x, y, z]: Point) => Vector3.create(x, y, z)

export const planarWidthTest: LiveRecipe = {
  id: 'planar-passage-width',
  label: 'Changing passage width',
  mount(report, setActions) {
    let modeIndex = 0
    let step = 0
    let disposed = false
    let busy = false
    let actorX: number | undefined
    let actors: Entity[] = []
    let following: { points: Point[]; next: number }[] = []
    let arrival: LiveRecipeResult | undefined
    const visuals: Entity[] = []
    const maps = new Map<WidthProfile, Awaited<ReturnType<typeof openWidthMap>>>()

    function clear() {
      for (const id of visuals.splice(0)) engine.removeEntity(id)
      actors = []
      following = []
      arrival = undefined
    }
    function release() {
      for (const map of maps.values()) map.dispose()
      maps.clear()
    }
    function marker(position: Point, scale: Point, color: Color4, rotation = Quaternion.Identity(), cylinder = false) {
      const id = engine.addEntity()
      visuals.push(id)
      Transform.create(id, { position: vec(position), scale: vec(scale), rotation })
      if (cylinder) MeshRenderer.setCylinder(id)
      else MeshRenderer.setBox(id)
      Material.setBasicMaterial(id, { diffuseColor: color })
      return id
    }
    function slab([x0, z0, x1, z1]: Rect, top: number, height: number, color: Color4) {
      marker([(x0 + x1) / 2, top - height / 2, (z0 + z1) / 2], [x1 - x0, height, z1 - z0], color)
    }
    function actions() {
      setActions([
        { label: labels[modes[modeIndex]], run: () => {
          if (disposed || busy || actorX !== undefined || following.length) return
          modeIndex = (modeIndex + 1) % modes.length
          release()
          void show(0)
        } },
        { label: step === 0 ? 'Start NPCs and narrow' : step === 1 ? 'Narrow to 0.50 m' : step === 2 ? 'Reopen to 1.50 m' : 'Reset',
          run: () => {
            if (disposed || busy || actorX !== undefined || following.length) return
            if (step === 0) {
              setActions(undefined)
              actorX = WIDTH_START[0]
            }
            else void show((step + 1) % WIDTH_STEPS.length)
          }
        }
      ])
    }
    async function show(next: number, move = false) {
      busy = true
      setActions(undefined)
      step = next
      const width = WIDTH_STEPS[step]
      const start = widthStart(step)
      const mode = modes[modeIndex]
      try {
        const routes = []
        for (const [i, profile] of WIDTH_PROFILES.entries()) {
          let points: Point[]
          if (mode === 'dotsnav') {
            points = nativeRows[step * WIDTH_PROFILES.length + i].points
          } else {
            let map = maps.get(profile)
            if (map) map.setWidth(width)
            else {
              map = await openWidthMap(mode, WIDTH_RADII[profile], width)
              if (disposed) {
                map.dispose()
                return
              }
              maps.set(profile, map)
            }
            points = map.route(start, WIDTH_GOAL).points
          }
          routes.push({ profile, points, ...checkWidthRoute(points, width, WIDTH_RADII[profile], start) })
        }
        clear()
        slab(WIDTH_BOUNDS, 0, .08, Color4.fromHexString('#495982'))
        slab(WIDTH_ISLAND, .65, .65, Color4.fromHexString('#232a37'))
        slab(widthLeaf(width), .65, .65, Color4.fromHexString('#ae4f86'))
        marker([WIDTH_GOAL[0], .15, WIDTH_GOAL[2]], [.2, .3, .2], Color4.Green())
        for (const [i, { profile, points }] of routes.entries()) {
          for (let j = 1; j < points.length; j++) {
            const pose = segmentPose(points[j - 1], points[j], .09 + i * .12, .0001)
            if (pose) marker(pose.position, pose.scale, colors[profile], pose.rotation)
          }
          const radius = WIDTH_RADII[profile]
          actors.push(marker([start[0], .15 + i * .28, start[2]], [radius * 2, .2, radius * 2], colors[profile], undefined, true))
        }
        const ok = routes.every((route, i) => route.valid && route.lane === expected[step][i])
        const result: LiveRecipeResult = {
          status: ok ? 'pass' : 'fail',
          metrics: { step, width, arrived: 0 },
          detail: labels[mode] + ' · ' + width.toFixed(2) + ' m\n' +
            routes.map(({ profile, lane, clearance, length }) =>
              profile + ' · ' + (lane ?? 'no path') + ' · ' + length.toFixed(2) + ' m · clearance ' + clearance.toFixed(3) + ' m'
            ).join('\n')
        }
        if (ok && move) {
          following = routes.map(({ points }) => ({ points, next: 1 }))
          arrival = { ...result, metrics: { step, width, arrived: routes.length }, detail: result.detail + '\nBoth NPCs arrived.' }
        } else {
          report(result)
        }
      } catch (error) {
        release()
        if (!disposed) report({ status: 'fail', detail: String(error) })
      } finally {
        busy = false
        if (!disposed && !following.length) actions()
      }
    }
    function advance(dt: number) {
      if (actorX !== undefined) {
        actorX = Math.min(WIDTH_MOVED[0], actorX + 2 * dt)
        for (const actor of actors) Transform.getMutable(actor).position.x = actorX
        if (actorX === WIDTH_MOVED[0]) {
          actorX = undefined
          void show(1, true)
        }
        return
      }
      for (const [i, route] of following.entries()) {
        const position = Transform.getMutable(actors[i]).position
        let remaining = dt * 4
        while (remaining > 0 && route.next < route.points.length) {
          const [x, , z] = route.points[route.next]
          const distance = Math.hypot(x - position.x, z - position.z)
          if (distance <= remaining) {
            position.x = x
            position.z = z
            route.next++
          } else {
            position.x += (x - position.x) * remaining / distance
            position.z += (z - position.z) * remaining / distance
          }
          remaining -= distance
        }
      }
      if (following.length && following.every(({ points, next }) => next === points.length)) {
        following = []
        if (arrival) report(arrival)
        arrival = undefined
        actions()
      }
    }
    engine.addSystem(advance)
    void show(0)
    return () => {
      disposed = true
      engine.removeSystem(advance)
      clear()
      release()
    }
  }
}
