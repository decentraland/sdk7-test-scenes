import { Billboard, ColliderLayer, engine, Material, MeshCollider, MeshRenderer, TextShape, Transform, type Entity } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import rooms from '../generated/procedural-rooms'
import type { Point } from '../navmesh/types'
import type { LiveRecipe, LiveRecipeResult } from '../recipes/types'
import { ROUND_SEEDS, generateRound, type Portal, type Profile, type Round } from './layout'
import { openRound, ROUND_MODES } from './navigation'
import { createRouteFollower, distance, type ProceduralRoute } from './routes'

const ROUND_CLOCK = Date.now
const EDIT_AFTER_METRES = .45
const FRAME_CLAMP = .1
const FLOOR_COLORS = ['#557db0', '#666db0', '#806eae'].map(Color4.fromHexString)

type Navigation = Awaited<ReturnType<typeof openRound>>

export const proceduralRoundTest: LiveRecipe = {
  id: 'procedural-floors',
  label: 'Procedural floors',
  mount(report, setActions) {
    let seed = 0
    let modeIndex = 0
    let profile: Profile = 'scout'
    let edit: 'obstacle' | 'gap' = 'obstacle'
    let generation = 0
    let navigation: Navigation | undefined
    let travel: ReturnType<typeof createRouteFollower> | undefined
    let round: Round
    let bot: Entity
    let targetMarker: Entity
    let text: Entity
    let gateSupport: Entity | undefined
    let changed = false
    let startPlatform: Entity | undefined
    let closingAt: number | undefined
    let startRouteMs = 0
    let openMs = 0
    let generationMs = 0
    let editMs = 0
    let peakMs = 0
    let updateTicks = 0
    let initialPortals: string[] = []
    let revisedPortals: string[] = []
    let activePortal: Portal | undefined
    const geometry: Entity[] = []
    const lines: Entity[] = []
    const point = ([x, y, z]: Point) => Vector3.create(x, y, z)

    function spawn(position: Point, size: Point, color: Color4, nested: Entity[] = geometry, rotation = Quaternion.Identity()) {
      const id = engine.addEntity()
      nested.push(id)
      Transform.create(id, { position: point(position), scale: point(size), rotation })
      Material.setBasicMaterial(id, { diffuseColor: color })
      return id
    }

    function remove(items: Entity[]) {
      for (const id of items.splice(0)) engine.removeEntity(id)
    }

    function setText(line: string) {
      TextShape.getMutable(text).text = line
    }

    function reset() {
      generation++
      navigation?.dispose()
      navigation = undefined
      travel = undefined
      closingAt = undefined
      activePortal = undefined
      startRouteMs = openMs = editMs = peakMs = updateTicks = 0
      initialPortals = []
      revisedPortals = []
      remove(lines)
      remove(geometry)
      gateSupport = startPlatform = undefined
      changed = false
      const started = ROUND_CLOCK()
      round = generateRound(seed)
      generationMs = ROUND_CLOCK() - started
      for (const slab of round.slabs) {
        const dz = slab.z1 - slab.z0
        const dy = slab.y1 - slab.y0
        const angle = Math.atan2(dy, dz)
        const id = spawn(
          [(slab.x0 + slab.x1) / 2, (slab.y0 + slab.y1) / 2 - Math.cos(angle) * .06,
            (slab.z0 + slab.z1) / 2 + Math.sin(angle) * .06],
          [slab.x1 - slab.x0, .12, Math.hypot(dy, dz)],
          slab.gate ? Color4.fromHexString('#2ac5ac') : FLOOR_COLORS[Math.round(slab.y0 / 3)],
          geometry, Quaternion.fromEulerDegrees(-angle * 180 / Math.PI, 0, 0)
        )
        MeshRenderer.setBox(id)
        if (dy || slab.y0 > 0) MeshCollider.setBox(id, ColliderLayer.CL_PHYSICS)
        if (slab.gate) gateSupport = id
      }
      const lift = round.portals.find((portal) => portal.kind === 'lift')
      if (lift) {
        const [x, y, z] = lift.waypoints[1]
        startPlatform = spawn([x, y - .06, z], [1.75, .12, 1.65], Color4.fromHexString('#f9c25b'))
        MeshRenderer.setBox(startPlatform)
      }
      const [x, y, z] = round.start.point
      bot = spawn([x, y + .22, z], [.44, .44, .44], Color4.Yellow())
      MeshRenderer.setSphere(bot)
      const [gx, gy, gz] = round.goal.point
      targetMarker = spawn([gx, gy + .18, gz], [.4, .36, .4], Color4.Green())
      MeshRenderer.setBox(targetMarker)
      text = spawn([8, 1.95, 3.5], [1, 1, 1], Color4.White())
      TextShape.create(text, { text: ROUND_SEEDS[seed].label + '\nChoose a method and run', fontSize: 2 })
      Billboard.create(text)
      controls()
    }

    function drawRoute(route: ProceduralRoute) {
      remove(lines)
      for (const leg of route.legs) {
        for (let i = 1; i < leg.points.length; i++) {
          const from = leg.points[i - 1]
          const to = leg.points[i]
          const d = distance(from, to)
          if (d < .03) continue
          const delta = Vector3.subtract(point(to), point(from))
          const direction = Quaternion.fromEulerDegrees(
            -Math.atan2(delta.y, Math.hypot(delta.x, delta.z)) * 180 / Math.PI,
            Math.atan2(delta.x, delta.z) * 180 / Math.PI,
            0
          )
          const marker = spawn(
            [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + .08, (from[2] + to[2]) / 2],
            [.055, .055, d], leg.portal ? Color4.Yellow() : Color4.fromHexString('#4ee0e2'), lines, direction
          )
          MeshRenderer.setBox(marker)
        }
      }
    }

    function changePassage() {
      if (edit === 'gap' && gateSupport !== undefined) {
        engine.removeEntity(gateSupport)
        geometry.splice(geometry.indexOf(gateSupport), 1)
        gateSupport = undefined
        return
      }
      const { x0, x1, z0, z1, y0, y1 } = round.gate
      const gate = spawn([(x0 + x1) / 2, (y0 + y1) / 2 + .35, (z0 + z1) / 2],
        [x1 - x0, 2, z1 - z0], Color4.fromHexString('#c65c6f'))
      MeshRenderer.setBox(gate)
      // This is a navigation obstacle for the NPC. It also blocks the Explorer avatar.
      MeshCollider.setBox(gate, ColliderLayer.CL_PHYSICS)
    }

    function finish(result: LiveRecipeResult) {
      travel = undefined
      closingAt = undefined
      navigation?.dispose()
      navigation = undefined
      setText(ROUND_MODES[modeIndex].label + ' · ' + result.status.toUpperCase() + '\n' + result.detail)
      console.log('[ground-procedural] ' + JSON.stringify({
        seed, profile, edit: activePortal ? 'none' : edit, connector: activePortal?.kind,
        mode: ROUND_MODES[modeIndex].id, ...result, initialPortals, revisedPortals, clock: 'Date.now'
      }))
      report(result)
      controls()
    }

    async function run(stamp: number) {
      setText('Preparing ' + ROUND_MODES[modeIndex].label)
      const start = ROUND_CLOCK()
      const opened = await openRound(round, profile, ROUND_MODES[modeIndex].id, rooms)
      if (stamp !== generation) { opened.dispose(); return }
      navigation = opened
      openMs = ROUND_CLOCK() - start
      const origin = activePortal?.from ?? round.start
      const goal = activePortal?.to ?? round.goal
      if (activePortal) {
        const [x, y, z] = origin.point
        Transform.getMutable(bot).position = Vector3.create(x, y + .22, z)
        const [gx, gy, gz] = goal.point
        Transform.getMutable(targetMarker).position = Vector3.create(gx, gy + .18, gz)
      }
      const query = ROUND_CLOCK()
      const route = navigation.plan(origin, goal)
      startRouteMs = ROUND_CLOCK() - query
      if (!route || (!activePortal && (!route.portals.includes(round.gatePortal) ||
          navigation.plan(round.start, round.isolated) || navigation.physicalGate?.() === false))) {
        throw new Error('Initial route, gate or isolated-floor control failed.')
      }
      if (activePortal && route.portals.includes(activePortal.id) === Boolean(activePortal.onlyScout && profile === 'heavy')) {
        throw new Error('Connector permission or approach control failed.')
      }
      initialPortals = route.portals
      travel = createRouteFollower(origin.point, route)
      drawRoute(route)
      setText('Following the original route')
    }

    function controls() {
      const special = round.portals.find((portal) => portal.kind !== 'stairs')
      setActions([
        { label: 'Seed · ' + ROUND_SEEDS[seed].label, run: () => { seed = (seed + 1) % ROUND_SEEDS.length; reset() } },
        { label: ROUND_MODES[modeIndex].label, run: () => {
          modeIndex = (modeIndex + 1) % ROUND_MODES.length
          if (ROUND_MODES[modeIndex].id === 'tilecache') edit = 'obstacle'
          reset()
        } },
        { label: 'NPC · ' + profile, run: () => { profile = profile === 'scout' ? 'heavy' : 'scout'; reset() } },
        ...(ROUND_MODES[modeIndex].id === 'tilecache' ? [] : [{
          label: edit === 'gap' ? 'Edit · Remove support' : 'Edit · Place obstacle',
          run: () => { edit = edit === 'gap' ? 'obstacle' : 'gap'; reset() }
        }]),
        { label: 'Run round', run: () => startRun() },
        ...(special ? [{ label: 'Run connector · ' + special.kind, run: () => startRun(special.id) }] : [])
      ])
    }

    function startRun(portalId?: string) {
      reset()
      activePortal = round.portals.find(({ id }) => id === portalId)
      const stamp = generation
      void run(stamp).catch((error: unknown) => {
        if (stamp === generation) finish({ status: 'fail', detail: String(error) })
      })
    }

    function update(dt: number) {
      if (!navigation || !travel) return
      const started = ROUND_CLOCK()
      try {
        if (!activePortal && !changed && travel.moved >= EDIT_AFTER_METRES) {
          closingAt = started
          changed = true
          changePassage()
          navigation.setGate(true)
          setText((edit === 'gap' ? 'Support removed' : 'Passage blocked') + '\nHolding on the lower floor')
        }
        if (closingAt !== undefined) {
          updateTicks++
          if (!navigation.update()) return
          const start = travel.position
          const route = navigation.plan({ deck: 0, point: start })
          if (!route || route.revision !== navigation.revision ||
              route.portals.includes(round.gatePortal) || navigation.physicalGate?.() === true) {
            throw new Error('Updated route still uses the closed gate, or no alternate was found.')
          }
          revisedPortals = route.portals
          editMs = ROUND_CLOCK() - closingAt
          closingAt = undefined
          travel = createRouteFollower(start, route)
          drawRoute(route)
          setText('Following the revised route')
        }
        travel.step(Math.min(FRAME_CLAMP, Math.max(0, dt)))
        const [x, y, z] = travel.position
        Transform.getMutable(bot).position = Vector3.create(x, y + .22, z)
        if (startPlatform && travel.action === 'lift') Transform.getMutable(startPlatform).position.y = y - .06
        if (!travel.complete) return
        if (distance(travel.position, (activePortal?.to ?? round.goal).point) > .35) throw new Error('NPC missed the target floor.')
        const outcome = activePortal
          ? initialPortals.includes(activePortal.id) ? 'Reached goal using ' + activePortal.kind + '.' : 'Restricted connector bypassed.'
          : 'Upper floor reached via a different stair.'
        finish({
          status: 'pass',
          detail: outcome + '\nOpen ' + openMs + ' ms' + (activePortal ? '' : ' · edit ' + editMs + ' ms'),
          metrics: { generationMs, openMs, startRouteMs, editMs, updateTicks,
            peakUpdateWorkMs: Math.max(peakMs, ROUND_CLOCK() - started), finalY: y, ...navigation.counts }
        })
      } catch (error) {
        finish({ status: 'fail', detail: String(error) })
      } finally {
        peakMs = Math.max(peakMs, ROUND_CLOCK() - started)
      }
    }

    reset()
    engine.addSystem(update)
    return () => {
      generation++
      engine.removeSystem(update)
      navigation?.dispose()
      remove(lines)
      remove(geometry)
    }
  }
}
