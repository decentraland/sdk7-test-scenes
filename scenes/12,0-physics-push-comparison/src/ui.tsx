import ReactEcs, { Button, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { Color4 } from '@dcl/sdk/math'
import { abortRun } from '.'
import { clearResults, Result, resultKey, results, status, Style, TestId, TESTS } from './state'

export function setupUi() {
  ReactEcsRenderer.setUiRenderer(panel)
}

function summary(test: TestId, style: Style): string {
  const result: Result | undefined = results[resultKey(test, style)]
  if (result === undefined) return `${style}: not run`
  switch (test) {
    case 'impulse-up':
    case 'impulse-falling':
      return `${style}: peak ${result.peak.toFixed(2)} m in ${result.seconds.toFixed(1)} s`
    case 'force-up':
      return `${style}: +${result.endHeight.toFixed(2)} m, ${result.endVerticalSpeed.toFixed(2)} m/s at the end`
    case 'knockback':
      return `${style}: ${result.distance.toFixed(2)} m, peak ${result.peak.toFixed(2)} m`
  }
}

// A left-aligned line of text with a fixed box, so every explorer lays the panel out alike.
function Line(props: { text: string; size: number; color?: Color4 }) {
  return (
    <Label
      value={props.text}
      fontSize={props.size}
      color={props.color ?? Color4.White()}
      textAlign="middle-left"
      uiTransform={{ width: 436, height: props.size + 8 }}
    />
  )
}

const panel = () => (
  <UiEntity
    uiTransform={{
      width: 460,
      flexDirection: 'column',
      alignItems: 'flex-start',
      positionType: 'absolute',
      position: { right: '1%', top: '3%' },
      padding: 12
    }}
    uiBackground={{ color: Color4.create(0, 0, 0, 0.75) }}
  >
    <Line text="Legacy vs physics pushes" size={18} />
    <Line text={status.text} size={14} color={Color4.Yellow()} />
    {TESTS.map((test) => (
      <UiEntity key={test.id} uiTransform={{ flexDirection: 'column', alignItems: 'flex-start', margin: { top: 8 } }}>
        <Line text={test.title} size={14} />
        <Line text={summary(test.id, 'legacy')} size={13} color={Color4.create(1, 0.65, 0.3, 1)} />
        <Line text={summary(test.id, 'physics')} size={13} color={Color4.create(0.45, 0.7, 1, 1)} />
        <Line text={`Expected: ${test.expect}`} size={11} color={Color4.Gray()} />
      </UiEntity>
    ))}
    <Button
      value="Clear results"
      fontSize={14}
      variant="secondary"
      uiTransform={{ width: 140, height: 36, margin: { top: 12 } }}
      onMouseDown={() => {
        abortRun()
        clearResults()
      }}
    />
  </UiEntity>
)
