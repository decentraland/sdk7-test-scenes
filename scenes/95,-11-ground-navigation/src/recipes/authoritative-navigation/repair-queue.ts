type QueueOptions = { maxPerTick: number; softBudgetMs: number; maxPending: number; maxWaitTicks: number }
export const repairBudget: Readonly<QueueOptions> = { maxPerTick: 2, softBudgetMs: 6, maxPending: 64, maxWaitTicks: 16 }

type JobState<T> =
  | { status: 'pending' | 'expired' | 'cancelled' }
  | { status: 'ready'; value: T }
  | { status: 'failed'; error: unknown }

export type RepairJob<T> = { read(): JobState<T>; cancel(): void }
export type RepairQueue = ReturnType<typeof createRepairQueue>

type Task = { enqueuedAt: number; expiresAfter: number; run(): void; expire(): void }
const host = globalThis as typeof globalThis & { performance?: { now(): number } }
const clock = () => host.performance?.now() ?? Date.now()

export function createRepairQueue(options: Partial<QueueOptions> = {}, now = clock) {
  const { maxPerTick, softBudgetMs, maxPending, maxWaitTicks } = { ...repairBudget, ...options }
  if ([maxPerTick, maxPending, maxWaitTicks].some((value) => !Number.isSafeInteger(value) || value <= 0) ||
      !Number.isFinite(softBudgetMs) || softBudgetMs <= 0) throw new RangeError('Repair budgets must be positive.')
  const pending = new Set<Task>()
  let tick = 0

  return {
    get pending() { return pending.size },
    enqueue<T>(run: () => T): RepairJob<T> | undefined {
      if (pending.size >= maxPending) return
      let state: JobState<T> = { status: 'pending' }
      const task: Task = {
        enqueuedAt: tick,
        expiresAfter: tick + maxWaitTicks,
        run() {
          try {
            state = { status: 'ready', value: run() }
          } catch (error) {
            state = { status: 'failed', error }
          }
        },
        expire: () => { state = { status: 'expired' } }
      }
      pending.add(task)
      return {
        read: () => state,
        cancel() { if (pending.delete(task)) state = { status: 'cancelled' } }
      }
    },
    drain() {
      tick++
      let expired = 0
      // The FIFO uses one deadline policy, so expired tasks are always at the head.
      for (const task of pending) {
        if (task.expiresAfter >= tick) break
        pending.delete(task)
        task.expire()
        expired++
      }
      const started = now()
      let dispatched = 0
      for (const task of pending) {
        if (task.enqueuedAt === tick || dispatched >= maxPerTick || (dispatched > 0 && now() - started >= softBudgetMs)) break
        pending.delete(task)
        task.run()
        dispatched++
      }
      return { dispatched, expired, pending: pending.size, elapsedMs: now() - started }
    }
  }
}
