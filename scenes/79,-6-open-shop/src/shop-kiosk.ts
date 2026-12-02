import {
  engine,
  InputAction,
  Material,
  MeshCollider,
  MeshRenderer,
  pointerEventsSystem,
  TextShape,
  Transform
} from '@dcl/sdk/ecs'
import { Color4, Vector3 } from '@dcl/sdk/math'
import { ExplorerUi, openExplorerUiAndWait, OpenExplorerUiResult } from '@dcl/sdk/explorer-ui'

export type ShopKioskOptions = {
  label: string
  ui: ExplorerUi.EU_SHOP | ExplorerUi.EU_SHOP_NAMES
  position: Vector3
  color: Color4
}

function describeNotOpened(openResult: OpenExplorerUiResult): string {
  switch (openResult) {
    case OpenExplorerUiResult.WAS_ALREADY_OPEN:
      return 'A panel is already open'
    case OpenExplorerUiResult.REJECTED_NOT_CURRENT_SCENE:
      return 'Rejected: you are not standing in this scene'
    case OpenExplorerUiResult.REJECTED_FEATURE_DISABLED:
      return 'Rejected: the shop is not available'
    case OpenExplorerUiResult.REJECTED_NO_USER_GESTURE:
      return 'Rejected: no user gesture'
    default:
      return `Not opened (${openResult})`
  }
}

export function createShopKiosk(options: ShopKioskOptions): void {
  const { label, ui, position, color } = options

  const kiosk = engine.addEntity()
  Transform.create(kiosk, { position: Vector3.add(position, Vector3.create(0, 1, 0)), scale: Vector3.create(1, 2, 1) })
  MeshRenderer.setBox(kiosk)
  MeshCollider.setBox(kiosk)
  Material.setPbrMaterial(kiosk, { albedoColor: color })

  const sign = engine.addEntity()
  Transform.create(sign, { position: Vector3.add(position, Vector3.create(0, 2.9, 0)) })
  TextShape.create(sign, { text: label, fontSize: 2, textColor: Color4.White() })

  const status = engine.addEntity()
  Transform.create(status, { position: Vector3.add(position, Vector3.create(0, 2.4, 0)) })
  TextShape.create(status, { text: '', fontSize: 1.5, textColor: Color4.Yellow() })

  const setStatus = (text: string) => {
    TextShape.getMutable(status).text = text
    console.log(`[openShop] ${label}: ${text}`)
  }

  pointerEventsSystem.onPointerDown(
    { entity: kiosk, opts: { button: InputAction.IA_POINTER, hoverText: `Open ${label}`, maxDistance: 8 } },
    () => {
      const shop = openExplorerUiAndWait(ui)

      setStatus('Opening...')

      shop
        .then((outcome) => {
          if (outcome.$case === 'notOpened') {
            setStatus(describeNotOpened(outcome.openResult))
            return
          }

          setStatus(`Opened, then ${outcome.$case}`)
        })
        .catch((error) => {
          console.error(`[openShop] ${label} could not be tracked`, error)
          setStatus('Error: see the scene console')
        })
    }
  )
}
