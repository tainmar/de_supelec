---
title: One interface for every mini-game
status: done
merged: 2026-12-31 03:32
priority: P1
domain: harness
gpu: no
assignee: JustinPar
files: client/games/, client/football/index.js, client/main.js
---

## What the player will see

Nothing yet: the next mini-games come faster, start and end the same way, and always bring one back where one was.

## Done when

- Each mini-game is a folder with one entry: `init(game)`, `update(dt)`, `end(reason)`, `score()`, `dispose()`. A page in that folder says what each may expect.
- Football goes through it, without a change for the player. It is the model: `client/football/index.js` already takes everything from one `game` object.
- Adding a game changes its own folder and one line in a list. Today it touches about ten places of `main.js` (H2 in `docs/AUDIT.md`).
- A test enters and leaves each game twenty times and finds neither a listener, nor a mesh, nor a picture left behind.
- `/?game=<name>` starts one directly, for the tests and the invitations.

## Proof

Pull request #100, accepted by the QA on 31 December 2026: every way in and out played on a computer and on an emulated phone beside `dev`, without a difference for the player. Over ten matches, 1154 to 1159 geometries, 239 to 245 textures and 152 listeners throughout; on `dev`, 1154 to 1157, 247 to 250 and 152. A toy game written from `client/games/README.md` alone took one folder and one line. Full check with #98 and #99: 41 steps of 42, all but `slow-arrival` (task `slow-arrival-crowd`). A real phone and the sound were not checked.

Left aside: if the file of a game cannot be downloaded, an invitation does nothing and says nothing (`games-leftovers`).

## Where it stands

**The page.** `client/games/index.js` holds the list and is the only file `main.js` speaks to; `client/games/README.md` is the contract, with how « le tempo », darts and hide-and-seek plug in. A game is a class with `init(game)`, `update(dt)`, `end(reason)`, `score()` and `dispose()`. The campus lends it an element, a group in the scene and listeners, and takes them back; a game that throws is put away and the campus goes on. Football goes through it from `client/football/`, where it stays while its picture is being worked on. `/?game=football` and `/?game=football&code=ABCDE` do what `/?foot` and `/?foot=ABCDE` still do.

**Found on the way, and repaired.** Football kept the bones (one picture each) and the shadow of its ten players after every match, and a match whose server answered after one had left stayed open. A body that is dressed again during a match (`Stage.dress`) left the old one's; the scenario now changes one in each match. Every body of the campus also made its own boxes for the bomb and the kit, seen in the match of the old computer only: they are the same for all.

**Tests.** `test/games.test.mjs` plays the host with games made for it. The scenario `games` of `npm run check` comes by `/?game=football`, then enters and leaves every game of the list twenty times, by the way back to the campus and by leaving it, and counts listeners, elements, timers that repeat, connections, and the meshes and pictures the game drew and did not give back. It failed three times before it passed: with the listeners of the controls not taken back (162 for 138), with the goals left in the scene, and with the bones kept (339 held for 179).

**Checked.** `npm run check -- --gpu`: 37 of 38 steps, the scenario `games` among them. The one that failed, `stoppage` (football over a network that is cut, in real time), fails about once in six on the commit before this work too, on a busy computer: it is not of this task, and deserves one. The first full check caught what playing the campus and football had not: in a match of Counter-Supélec, football was asked whom it hides before being set up. Repaired, with its test.

**Played**, on a computer with keys and mouse and on a phone with thumbs, both in the same match: in by `/?game=football`, the notice on the phone and « Rejoindre », a friend by `/?foot=CODE` and another by `/?game=football&code=CODE`, out by the menu and by Échap, walking again afterwards, `/?cs`. Not checked: a real phone, the sound.

**Not done on purpose.** Sounds of football stay in `audio.js`, its screen in `index.html` and `style.css`: moving them changes nothing for the player and would meet the work on its picture. `game.send` for a game that lives in the room of the campus (hide-and-seek) is described in the README, not built.

## The server side: advice for the relay

Only one thing was shared now, because the relay would have copied it: `Hub::announce_play(name, code, host, from)` and the message `newplay`, in place of `announce_football` and `newfoot`. The rest of `crates/football-server/` is better shared when the relay exists, by whoever writes it, as the first commit of its pull request: a trait drawn from one game alone would be guessed, and #76 has just rewritten this code.

What is not football in it, and what the relay needs as it is:

| In `crates/football-server/` | What it does | For the relay |
|---|---|---|
| `serve` in `lib.rs` | the hello within 10 s, the reserved names (`Visitor`), three tries to enter a room, pings, `Pace`, the limit of messages, leaving or being lost | the same, to the letter |
| `Football::find`, `new_code`, `summaries`, `/foot/matches` | the room of a code, else the fullest with a place, else a new one; what the campus lists; what a deployment waits for | the same, with 3 places a side |
| `Live::join`, `remove`, `lose`, `come_back` | a person takes the place of a computer and gives it back; the key of #76 | the same |
| `DOZE`, `WARN`, `KICK` | nobody at the controls: a computer plays, then the place is freed | the same, shorter: a game lasts a minute |
| `end` told once, with its number | whoever comes back after a cut hears it once | the same, and the rematch raises the number |
| `by_hand` | the checks step the game themselves, with a seed | the same: the scenario `games` needs it |

The shape that would do, in a crate of its own (`crates/play-server/`), with football moved onto it without a change for the player:

```rust
pub trait Rules: Send + 'static {
    const NAME: &'static str;   // "relais": the path of its WebSocket, its name in client/games/index.js
    const SEATS: usize;         // places for people; computers take those left
    fn new(seed: u64, level: u8) -> Self;
    fn seat(&mut self, slot: usize, human: bool);
    fn input(&mut self, slot: usize, tick: u32, bytes: &[u8]);
    fn step(&mut self) -> Vec<Value>;          // what is rare, told to all: a goal, a glass put down
    fn write(&self, out: &mut Vec<u8>);        // the state, 30 times a second
    fn over(&self) -> Option<Outcome>;         // told once, kept for whoever is signed in
}
```

For « le tempo » in particular:

- **The rules once, in Rust**, without a clock nor a dependency, as `crates/football/`: the beats, the size of a sip from the distance to the beat, the handover, the computers. If the page must judge ahead of the server, compile them for it (`tools/football/build.mjs` takes one more name) and let `npm run check` compare the committed file, as it does for football.
- **The server gives the beats as ticks of its own**: the tick of the first one and the number of ticks between two, again at each relay since the tempo changes. The page turns them into times of `audio.ctx` with the offset it measures by its pings, and schedules the claps ahead. A sound played when a message arrives is late by the network.
- **A tap travels with the tick the player meant.** The server takes that tick only within what the connection allows, which `Pace` knows: not earlier than the arrival minus the delay it has measured for this browser. Inside that window the player is believed, outside the arrival counts. With the tenth of a second of margin asked for in the task, a slow network does not lose and a cheat gains nothing worth it.
- **The level of the computers is one number**, the spread of their taps around the beat, sent in the hello and kept only when one opens the room: who joins takes what is there.
- **The rematch is a message** on the same connection: the room starts again with the same seats and the next number. Nobody leaves `playing` on the page.
- **Others may play**: announce with `announce_play("relais", …)`; the page already shows the `news` of the game and joins with its code.
