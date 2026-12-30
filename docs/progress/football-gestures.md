---
title: Football: saves, slides and falls that look like the real thing
status: ready
priority: P1
domain: graphics
gpu: no
assignee: Robirobz
files: client/football/stage.js, crates/football/src/play.rs, crates/football/src/tests.rs, client/football/match.wasm, tools/check/scenarios.mjs
---

Asked by Justin, a collaborator, on 2026-12-30, after playing: « Le goal bug dès qu'il fait un arrêt. Quand les joueurs font un tacle ils ne sont plus visibles près du sol. » Robin's agent has it.

## What the player will see

A goalkeeper who dives, lands with the ball, gets up and throws it. A slide where one sees a whole player on the ground, from every side. Nobody who sinks into the floor, floats above it or changes pose in one frame.

## Done when

- **Both faults are reproduced first**, on what is online and on `dev`, and the task says how. A repair of something one has not seen is a guess.
- After a save, the dive goes to its end with the ball in the hands, then the goalkeeper gets up. No frame where the body or the ball jumps: a test in `crates/football` plays a save and measures it.
- During a slide, a fall and a dive, the whole body stays in the picture: no foot, leg or hip under the floor, and none that hangs in the air. A scenario of `npm run check` puts each gesture in front of the camera and fails if a body goes below the floor.
- A dive has arms that go to the ball, not a stiff cross. A slide rests on a hip and a hand, one leg in front. A fall ends on the ground, not on the tips of the feet and the hands.
- The rules stay fair: how often the goalkeeper stops a shot, and how long a slide costs, change only on purpose, with the figures before and after.
- `npm run football` was run and the file committed. The budgets of a phone hold.

## Take the time to do it well

- Look at every gesture from close by, from the front, the side and the back, at its beginning, its middle and its end. Open the pictures and look at them before you write that it works.
- Then play a whole match on an emulated phone, 844x390, with the network delay of `npm run playtest`: many faults only show there. Two players, both screens.
- Try the three qualities: the fault of the slides may be in one of them only.
- Another agent than the one who wrote it judges it, as in `docs/LOOP.md`, and tries to break it.
- Say plainly what could not be checked. A real phone has to confirm it.

## Where it stands

Not started. What was found on 2026-12-30 by reading the code and by putting ten players in each gesture, in medium quality, on an emulated phone:

- **The goalkeeper, probable cause.** `save()` in `crates/football/src/play.rs` calls `self.act(p, Act::Hold, V2::ZERO)` as soon as the ball is caught, so the dive stops in the middle, after 0.1 to 0.4 s. The page (`Body.draw` in `client/football/stage.js`) then brings a body stretched out in the air back on its feet in about 0.1 s, and the ball goes from the ends of the arms to the chest, 1.05 m high, in one step (`carry()` in `play.rs`). Read in the code, not yet watched in a match.
- **The dive** turns the whole body by 77 degrees around the feet, arms spread like a cross, and nothing brings the hands to the ball.
- **The slide: not reproduced.** Nobody disappeared, but the pose is wrong. The body leans back by 72 degrees around the feet and is lifted by 5 units (10 cm). From the side it lies in the air, propped up on the heels. From behind, only the head and the back show, as if the legs were under the floor.
- **The fall** is a plank between the tips of the feet and the hands.
- Still to try for the slides: the version online, low and high quality, a real match with the network delay, an iPhone. The camera cuts the picture along the west wall with an oblique near plane (`look()`), which also changes the precision of the depth: a body close to the floor is what would suffer first.
- Since the second pull request of `football-street`, the computer slides more often, so this shows more.

From left to right, then below: a slide after 0.4 s, a dive after 0.3 s, a fall after 0.5 s, and the goalkeeper 0.1 s after the dive was replaced by the ball in the hands.

![The gestures before](img/football-gestures-before.webp)
