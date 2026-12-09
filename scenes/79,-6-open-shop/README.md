# SDK7 Open Shop

Tests opening the in-game shop from inside a scene.

A kiosk calls `openExplorerUiAndWait(ui)` with one of the two shop panels of `ExplorerUi`. The explorer opens its
shop, and the scene learns whether the request was accepted and when the player left the shop. The scene only says where
the shop opens: what the player browses or buys there never reaches it.

## Kiosks

- **Shop** asks for `ExplorerUi.EU_SHOP` (8): the shop on its overview.
- **Shop names** asks for `ExplorerUi.EU_SHOP_NAMES` (9): the shop on its Names section, where a NAME is claimed.

The yellow line over a kiosk shows the last outcome. Every outcome is also logged with the `[openShop]` prefix.

The explorer accepts the request only on the tick of the click, so the call is the first thing the click handler does and
does not sit behind an `await`.

## What to expect

| Case | Result |
| --- | --- |
| Click **Shop** | The shop opens on its overview. After closing it: `Opened, then closed` |
| Click **Shop names** | The shop opens on its Names section. After closing it: `Opened, then closed` |
| Open the shop from the explorer's own menu after a **Shop names** request | It opens on its overview again |
| The shop is off for the explorer, or the explorer predates the two values | `Rejected: the shop is not available` |
| A panel is already open when the request arrives | `A panel is already open` |

The player can move between the shop's sections freely once it is open. The request only decides the first one.

## Setup

1. `npm install`, then `npm run start -- --no-client` in this folder.
2. In the explorer, connect to the local scene with the in-game shop enabled. In the Unity explorer that is the
   `alfa-in-game-shop` feature flag (on by default in the Editor); `--in-game-shop false` turns it off to see the rejection.

## SDK version

The scene is pinned to the `@dcl/sdk` build that first carries `EU_SHOP` and `EU_SHOP_NAMES`. Repin it to a stable release
once one includes them.
