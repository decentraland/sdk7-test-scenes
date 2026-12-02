import type { OpenNavigation } from './types'
export declare const openNavigation: OpenNavigation

import type { Point, PreparedMesh } from './types'

export declare function getPatchedDetour(data: PreparedMesh): Promise<{
  setFlags(include: number, exclude: number): void
  wallSegmentsAt(point: Point, options?: { includePortals?: boolean; maxSegments?: number }): {
    success: boolean; status: number; truncated: boolean; segments: { start: Point; end: Point; neighbourRef: number }[]
  } | undefined
  findSlicedCorridor(start: Point, goal: Point, options?: {
    anyAngle?: boolean; iterationsPerBatch?: number; maxIterations?: number; maxPathPolys?: number
  }): { complete: boolean; refs: number[]; iterations: number; batches: number }
  dispose(): void
}>
