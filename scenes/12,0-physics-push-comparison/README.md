# Physics push comparison

Runs the same player push twice, once under the legacy push rules (the SDK default) and once
with `{ legacy: false }`, and records how the player moved each time.

Orange pads push with the legacy rules, blue pads with the physics rules. Step on a pad to run
its test; step off and on again to repeat it. The panel on the right shows the latest result of
each pad, and every run prints one line to the console (the values below only show the format):

```
physics-push-result {"test":"impulse-up","style":"legacy","peak":12.3,"distance":0,"seconds":3.1,"endHeight":0,"endVerticalSpeed":0}
```

## Tests

| Pad | What it does | What to compare |
| --- | --- | --- |
| A. Impulse up | 20 m/s upward impulse from standing | Peak height: similar in both styles |
| B. Impulse while falling | Lifts the player 20 m, then applies the same impulse 5 m above the pad | Legacy cancels the fall and peaks high; physics keeps the fall speed and peaks low |
| C. Force up | A steady upward force of 15 for 6 s | Legacy hovers near the ground; physics climbs at a steady speed |
| D. Knockback | 20 m/s horizontal impulse along the marked lane | Distance travelled |

Gliding is not automated: jump from pad B's drop and open the glider before the impulse fires to
compare how each style lifts a gliding player.

## Clients

An explorer that does not read physics pushes ignores the blue pads: the player is not pushed.
Tests A and D then record zeros, test C records zeros after its 6 s, and test B records the 5 m
the impulse would have fired at, as the player just lands.

The scene pins an `@dcl/sdk` build that has the `legacy` push option.
