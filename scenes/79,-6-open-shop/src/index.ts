import { Color4, Vector3 } from '@dcl/sdk/math'
import { ExplorerUi } from '@dcl/sdk/explorer-ui'
import { createShopKiosk } from './shop-kiosk'

export function main() {
  createShopKiosk({
    label: 'Shop',
    ui: ExplorerUi.EU_SHOP,
    position: Vector3.create(5, 0, 10),
    color: Color4.create(0.2, 0.4, 0.9, 1)
  })

  createShopKiosk({
    label: 'Shop names',
    ui: ExplorerUi.EU_SHOP_NAMES,
    position: Vector3.create(11, 0, 10),
    color: Color4.create(0.9, 0.4, 0.2, 1)
  })
}
