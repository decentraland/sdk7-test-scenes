import { expect, test } from 'vitest'
import { createRepairQueue } from '../src/recipes/authoritative-navigation/repair-queue'

test('drains FIFO within the count cap and stops admitting work after the time budget', () => {
  let clock = 0
  const queue = createRepairQueue({ maxPerTick: 2, softBudgetMs: 6 }, () => clock)
  const jobs = [7, 1, 1, 1].map((cost, id) => queue.enqueue(() => { clock += cost; return id }))
  expect(queue.drain()).toEqual({ dispatched: 1, expired: 0, pending: 3, elapsedMs: 7 })
  expect(jobs.map((job) => job?.read())).toEqual([
    { status: 'ready', value: 0 }, { status: 'pending' }, { status: 'pending' }, { status: 'pending' }
  ])
  expect(queue.drain()).toEqual({ dispatched: 2, expired: 0, pending: 1, elapsedMs: 2 })
  expect(jobs.map((job) => job?.read())).toEqual([
    { status: 'ready', value: 0 }, { status: 'ready', value: 1 }, { status: 'ready', value: 2 }, { status: 'pending' }
  ])
})

test('a solver failure is isolated and work enqueued during a drain waits for the next update', () => {
  const queue = createRepairQueue({}, () => 0)
  const broken = queue.enqueue(() => { throw new Error('test solver') })
  const addsWork = queue.enqueue(() => queue.enqueue(() => 'next update'))
  expect(queue.drain()).toEqual({ dispatched: 2, expired: 0, pending: 1, elapsedMs: 0 })
  expect(broken?.read()).toMatchObject({ status: 'failed' })
  const next = addsWork?.read()
  expect(next?.status).toBe('ready')
  if (next?.status !== 'ready') throw new Error('Parent job did not finish.')
  expect(next.value?.read()).toEqual({ status: 'pending' })
  expect(queue.drain().dispatched).toBe(1)
  expect(next.value?.read()).toEqual({ status: 'ready', value: 'next update' })
})
