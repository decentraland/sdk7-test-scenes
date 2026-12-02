import { Detour, importNavMesh, init, NavMeshQuery, Raw, statusDetail, statusSucceed } from 'recast-navigation'
import { findDetourSlicedPath, supportsDetourSlicedPath } from './detour-sliced-path'
import { readDetourWallSegments, supportsDetourWallSegments } from './detour-wall-segments'
import { createDetourNavigatorFromMesh, findDetourEndpoint, fromDetour } from './detour-query'
import { resolveSnapExtents } from './geometry'
import type { OpenNavigation, Point, PreparedMesh } from './types'

let initialization: Promise<void> | undefined

export function initializeDetour() {
  initialization ??= init().catch((error: unknown) => {
    initialization = undefined
    throw error
  })
  return initialization
}

async function importDetourMesh(data: PreparedMesh) {
  if (data?.format !== 1 || data.backend !== 'detour') throw new Error('Expected a Detour mesh with format 1.')
  if (!Array.isArray(data.mesh) || !data.mesh.length ||
      !data.mesh.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
    throw new Error('Invalid Detour mesh bytes.')
  }
  await initializeDetour()
  const { navMesh } = importNavMesh(Uint8Array.from(data.mesh))
  if (!navMesh.getMaxTiles()) {
    navMesh.destroy()
    throw new Error('Detour could not import the mesh.')
  }
  return navMesh
}

export const openNavigation: OpenNavigation = async (data, options) => {
  const snapExtents = resolveSnapExtents(options)
  const navMesh = await importDetourMesh(data)
  try {
    return createDetourNavigatorFromMesh(navMesh, undefined, undefined, snapExtents)
  } catch (error) {
    navMesh.destroy()
    throw error
  }
}

export async function getPatchedDetour(data: PreparedMesh) {
  const mesh = await importDetourMesh(data)
  if (!supportsDetourWallSegments() || !supportsDetourSlicedPath()) {
    mesh.destroy()
    throw new Error('This Detour runtime requires the patched navigation bindings.')
  }
  let query: NavMeshQuery | undefined
  try {
    query = new NavMeshQuery(mesh)
  } catch (error) {
    mesh.destroy()
    throw error
  }
  function activeQuery() {
    if (!query) throw new Error('Detour query has been disposed.')
    return query
  }
  return {
    setFlags(include: number, exclude: number) {
      if (![include, exclude].every((value) => Number.isInteger(value) && value >= 0 && value <= 0xffff)) {
        throw new RangeError('Detour filter flags must be unsigned 16-bit integers.')
      }
      const filter = activeQuery().defaultFilter
      filter.includeFlags = include
      filter.excludeFlags = exclude
    },
    wallSegmentsAt(point: Point, options: { includePortals?: boolean; maxSegments?: number } = {}) {
      const current = activeQuery()
      const nearest = findDetourEndpoint(current, point)
      if (!nearest) return undefined
      const result = readDetourWallSegments(current, nearest.nearestRef, options)
      return { ...result, truncated: statusDetail(result.status, Detour.DT_BUFFER_TOO_SMALL),
        segments: result.segments.map(({ start, end, neighbourRef }) =>
        ({ start: fromDetour(start), end: fromDetour(end), neighbourRef })) }
    },
    findSlicedCorridor(start: Point, goal: Point, options?: Parameters<typeof findDetourSlicedPath>[3]) {
      const current = activeQuery()
      const from = findDetourEndpoint(current, start)
      const to = findDetourEndpoint(current, goal)
      if (!from || !to) return { complete: false, refs: [], iterations: 0, batches: 0 }
      const result = findDetourSlicedPath(current, { ref: from.nearestRef, position: from.nearestPoint },
        { ref: to.nearestRef, position: to.nearestPoint }, options)
      const complete = statusSucceed(result.status) && !statusDetail(result.status, Detour.DT_PARTIAL_RESULT) &&
        !statusDetail(result.status, Detour.DT_BUFFER_TOO_SMALL) && !statusDetail(result.status, Detour.DT_OUT_OF_NODES) &&
        result.refs[result.refs.length - 1] === to.nearestRef
      return { complete, refs: complete ? result.refs : [], iterations: result.iterations, batches: result.batches }
    },
    dispose() {
      if (!query) return
      Raw.destroy(query.defaultFilter.raw)
      query.destroy()
      mesh.destroy()
      query = undefined
    },
  }
}
