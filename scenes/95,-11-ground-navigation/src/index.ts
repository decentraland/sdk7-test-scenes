import { mountGroundLab } from './ground-lab'
import { twoFloorTests } from './navmesh/examples/live-comparison'
import { proceduralRoundTest } from './procedural/scene'
import { glbRoundTest } from './procedural/glb-round-scene'
import { planarWidthTest } from './procedural/planar-width-scene'
import { coupledTopologyTest } from './procedural/coupled-scene'
import { liftTransferTest } from './procedural/lift-transfer-scene'
import { destructibleBridgeTest } from './procedural/destructible-bridge-scene'
import { randomBridgeTest } from './procedural/random-bridge-scene'
import { nativeReferenceTest } from './procedural/reference-scene'
import { authoringLiveRecipes } from './recipes/recipe-authoring-scene'
import { creatorBehaviorLiveRecipes } from './recipes/recipe-creator-behavior-scene'
import { creatorGeometryRecipes } from './recipes/recipe-creator-geometry'
import { creatorGeometryLiveRecipes } from './recipes/recipe-creator-geometry-scene'
import { creatorOpsRecipes } from './recipes/recipe-creator-ops'
import { creatorScenarioReplays } from './recipes/creator-scenario-replays'
import { engineRecipeScenarios } from './recipes/recipe-engine'
import { gameplayRecipeScenarios } from './recipes/recipe-gameplay'
import { recipeRuntimeScenarios } from './recipes/recipe-runtime'
import { remoteLandingTest } from './recipes/remote-landing'
import { helperDeliveryTest } from './recipes/delivery/scene'
import { box3dMoverRecipes } from './recipes/box3d-mover-scene'
import { box3dMoverExamples } from './recipes/box3d-mover-examples-scene'
import { mountTraversalPlayground } from './traversal/playground'
import { TRAVERSAL_SCENARIOS } from './traversal/registry'

export function mountNavigationLab(playbackRate = 1) {
  return mountTraversalPlayground([...creatorScenarioReplays, ...TRAVERSAL_SCENARIOS], mountGroundLab, [
    {
      id: 'authoring', label: 'SDK7 authoring', simulations: creatorGeometryRecipes,
      live: [...authoringLiveRecipes, ...creatorGeometryLiveRecipes, ...creatorBehaviorLiveRecipes]
    },
    { id: 'gameplay', label: 'Gameplay', simulations: [...recipeRuntimeScenarios, ...gameplayRecipeScenarios] },
    { id: 'navigation-apis', label: 'Navigation APIs', simulations: engineRecipeScenarios },
    { id: 'runtime-operations', label: 'Runtime operations', simulations: creatorOpsRecipes }
  ], playbackRate, [...box3dMoverRecipes, box3dMoverExamples, proceduralRoundTest, glbRoundTest, remoteLandingTest, helperDeliveryTest, ...twoFloorTests, nativeReferenceTest, planarWidthTest, coupledTopologyTest, liftTransferTest, destructibleBridgeTest, randomBridgeTest])
}

export function main() {
  mountNavigationLab()
}
