export type Style = 'legacy' | 'physics'
export type TestId = 'impulse-up' | 'impulse-falling' | 'force-up' | 'knockback'

export type Result = {
  /** highest point reached above the pad, in metres */
  peak: number
  /** furthest horizontal distance from the pad, in metres */
  distance: number
  /** how long the run lasted, in seconds */
  seconds: number
  /** height above the pad when the run ended, in metres */
  endHeight: number
  /** mean vertical speed over the run's last second, in m/s */
  endVerticalSpeed: number
}

export const IMPULSE_UP = 20 // m/s
export const KNOCKBACK = 20 // m/s
export const FORCE_UP = 15 // between g (10) and 4g (40), where the two styles differ most
export const FORCE_SECONDS = 6
export const DROP_HEIGHT = 20 // m above the pad the falling test starts from
export const DROP_TRIGGER_HEIGHT = 5 // m above the pad where the falling test's impulse fires

export const TESTS: { id: TestId; title: string; expect: string }[] = [
  {
    id: 'impulse-up',
    title: `A. Impulse up ${IMPULSE_UP} m/s, standing`,
    expect: 'similar peak in both'
  },
  {
    id: 'impulse-falling',
    title: `B. Impulse up ${IMPULSE_UP} m/s, while falling`,
    expect: 'legacy cancels the fall and peaks high; physics keeps the fall speed and peaks low'
  },
  {
    id: 'force-up',
    title: `C. Force up ${FORCE_UP} for ${FORCE_SECONDS} s`,
    expect: 'legacy hovers near the ground; physics climbs at a steady speed'
  },
  {
    id: 'knockback',
    title: `D. Knockback ${KNOCKBACK} m/s along the lane`,
    expect: 'compare the distance travelled'
  }
]

export const results: Record<string, Result | undefined> = {}

/** What the scene is doing right now, shown in the panel. */
export const status = { text: 'Step on a pad' }

export function resultKey(test: TestId, style: Style): string {
  return `${test}:${style}`
}

export function clearResults() {
  for (const key of Object.keys(results)) delete results[key]
}
