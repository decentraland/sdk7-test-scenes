import { openNavigation } from '../runtime.mjs'
import mesh from './glb-mesh'
import { glbLayout } from './glb-layout'
import { mountTwoFloorExample } from './two-floors'

export function startGlbNavigationExample() {
  return mountTwoFloorExample(openNavigation, mesh, undefined, 64, glbLayout)
}
