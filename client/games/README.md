# Mini-games

A mini-game is something one plays on the campus for a few minutes: football in the Cratère, the « Trophée Ricard », the serves of the tennis court and the bench press of the weight room today, darts and hide-and-seek next. Each is **a folder with one entry**, and `index.js` here is the only file that knows them all. `main.js` speaks to `index.js`, never to a game.

## Adding one

1. Write `client/games/<name>/index.js`, whose default export is a class with the five methods below.
2. Add one line to `GAMES` in `index.js`, in alphabetical order.

Nothing else changes: not `main.js`, not `index.html`, not `style.css`, not `audio.js`. `/?game=<name>` then starts it, and `/?game=<name>&code=ABCDE` joins the game of a friend. The scenario `games` of `tools/check/scenarios.mjs` enters and leaves every game of the list twenty times without being told about the new one.

Football was written before this folder: it stays in `client/football/`, its screen in `index.html` and `style.css`, its sounds in `audio.js`. A new game keeps all of that in its own folder: `relais/` is the one to copy.

Every game is played with the phone on its side, as the campus is: held upright, the page asks to turn it (`#rotate`), and the game goes on underneath.

Escape opens and closes the pause of the game, with a way out in it: listen to it on `document`. The back button of a phone sends the same key.

## The entry

The campus makes one of the class when the page opens, with no argument. Then:

| | When | What it may expect |
|---|---|---|
| `init(game)` | on arriving on the campus, once its map is there, and again after each `dispose()` | `game` (below) is its only door to the rest. Show what is there even when nobody plays: a table, a target, the match of the others. **Be cheap**: no download here, load sounds and models when one plays |
| `update(dt)` | every frame on the campus, played or not; `dt` in seconds, 0.25 at most | `game.at()` says where the player is. Time is `performance.now()`, chance comes from the server or from a seed |
| `end(reason)` | the campus takes the player out: `'away'` they leave the campus, `'other'` they start another game, `'leave'` by any other way | stop at once, tell the server, give the screen back. Do not call `game.left()`: the campus knows |
| `score()` | at any time, by the campus and the tests | `null` when one does not play; else `{ points: [one number per side], side: mine, over: whether it is finished }` |
| `dispose()` | on leaving the campus, after `end('away')` if one was playing | leave nothing: see below. The same object gets `init` again at the next visit |

What the campus reads besides. Only `playing`, `opening` and `play` are needed to be played at all. `playing`, `opening`, `news`, `awaits`, `offer`, `doing` and `walks` are read before `init` and away from the campus, so they are fields of the class; the rest is only asked of a game that is set up:

| | |
|---|---|
| `playing` | true from `game.enter()` until the player is out |
| `opening` | true while `play()` waits for the server |
| `play(code)` | start, or join the game of that code. Ends with `game.enter()`, or with `game.toast()` of why not |
| `near(at)`, `label()` | whether one may start from this place of the campus (`[x, y, z]` in units), and what the button then says: « Jouer au foot » |
| `news` | what the notice says when somebody else starts one: « lance un match de foot dans le Cratère… » |
| `awaits` | what the lobby says to whoever came by an invitation: « le match de foot t’attend dans le Cratère » |
| `offer` | how one proposes it to somebody in the list of who is there: « un match de foot ». Without it, it is not proposed: a game one plays alone. The server opens the room, see `reserve_with` in `crates/server/src/web.rs` |
| `doing` | what that list says of whoever plays it: « joue au foot » |
| `cut` | true while the game has lost its server: the campus shows « Reconnexion… » |
| `walks` | true for a game played while walking: the campus keeps its camera, its controls and its screen |
| `film(camera, dt)`, `ear`, `eye` | a camera of its own: place it each frame. `ear` is where one listens from, `eye` what the eye gets used to and where one stands to know what the walls hide: a place where one could walk, or the whole campus is drawn. Both default to the camera |
| `hides(room, id)` | bodies of the campus not to draw: their owner is in the game |
| `hear(event)`, `see(state)`, `poses(id, model, dt)` | for a game played in the room of the campus, below |
| `clears(pos)` | places where the inhabitants must not stand meanwhile |

## What `game` gives

| | |
|---|---|
| `name` | its name in the list |
| `root` | an empty element over the picture, for everything the game shows: buttons, score, its `<link rel="stylesheet">`. Removed with all it holds after `dispose()` |
| `scene` | an empty group in the scene of the campus, for everything the game draws. Units are inches, y is up |
| `on(target, type, heed, options)` | `addEventListener`, taken back after `dispose()`, not when a game ends: use it for the listeners of `init`. A visit takes back its own, or they add up from one game to the next |
| `camera`, `renderer`, `audio`, `phone` | those of the campus; `phone` is true on a phone or a tablet. `audio.ctx` and `audio.out(pos, gain)` are enough to make one's own sounds |
| `at()` | where the player stands on the campus, `[x, y, z]`, or nothing yet |
| `yaw()`, `furniture()` | where the player looks, in degrees; the entities of the map |
| `hello()` | who they are: `{ name, look, campus: [room, id] }`, to send to the server |
| `enter()` | **call it when the player is in.** The campus puts away its menus, notices, keys and pointer, and its screen unless the game `walks` |
| `left(message)` | **call it when the player is out by the game's own doing**: its button, the end, a lost server. `message`, if any, is shown |
| `lost()` | call it when `cut` changes |
| `toast(text)`, `invite(url, text)`, `quest(id)` | a short word on the screen; the share sheet or the clipboard; a quest achieved, as told by the server. The campus then shows a notice in the middle of the screen: a game with a panel at its end tells the quest once one leaves |
| `send(message)` | to the room of the campus, below |
| `bars(offsets)` | moves the bars of the bench presses, which the campus draws: how far each is from its rack |
| `touched(now)` | call it while the player touches the controls of the game: nobody is sent away for idleness meanwhile |

## Leave nothing

After `dispose()`, the page is as if the game had never been set up:

- no listener: those of `game.on` go by themselves, any other is yours to remove;
- nothing in `game.scene` — the campus says so in the console, which fails the checks — and geometries, materials and pictures made for a game are disposed of at its end. What is costly to make again and small to keep may stay in the object, out of the scene: football keeps its goals;
- no element outside `game.root`, no timer, no connection, no class on `<html>`;
- a server answer that arrives too late is thrown away: `Football.open` shows how.

One game that throws is put away until the next visit and the campus goes on; the player is told.

## The server side

The server decides the result; the page shows it and, if the game needs it, plays ahead. A game has its WebSocket apart from the rooms of the campus, as `/foot`, and uses `client/link.js`, which comes back by itself after a cut. `Hub::announce_play(name, code, host, from)` tells everybody on the campus that one starts: the page shows the `news` of the game and joins with `play(code)`.

`crates/play-server/` does all that is not the rules: rooms and their codes, places, who falls asleep, is cut off or comes back, the end of a game for the accounts and the quests, the WebSocket and slow phones. A game gives it a type that is a `Game` (`crates/play-server/src/room.rs`): its path, its places, its ticks a second, then `sit`, `hear`, `step`, `write`… `crates/football-server/src/lib.rs` is the example, and the tests of `room.rs` hold a game of a few lines. To add one:

1. the rules in a crate without a clock nor a dependency, as `crates/football/`;
2. a crate for its `Game`, and `pub type MyGame = Rooms<…>`;
3. in `crates/server`, its router, its summary in `/health`, its announcement and its line in `reserve_with`, beside those of football.

**A game played in the room of the campus**, where everybody around sees it, needs neither a crate nor a connection of its own: `muscu/` is the example, with `crates/server/src/benchpress.rs`.

- `game.send({ … })` reaches `Room::on_message` as `{ t: 'play', g: <name>, … }`. Not with a key `k`: that is the number of a message that must arrive.
- `p.tell(json!({ "e": "play", "g": <name>, … }))` tells one player, and the game hears it with `hear(event)`.
- What everybody sees goes in `play.<name>` of the snapshot, only while there is something to see: `see(state)` gets it with each snapshot, or `null`.
- `poses(id, model, dt)` gives a body of the campus another pose and another place, and returns `[x, y, z]`, or `null` for who does not play.

## The example: the « Trophée Ricard »

`relais/` is what a game looks like, one file for each thing it does:

| | |
|---|---|
| `index.js` | the entry, and all that is loaded when nobody plays, with the table and its place on the campus (`table.js`) |
| `play.js` | one visit, loaded when somebody plays: the lesson the first time, the hands, the races one after the other, the end |
| `race.js`, `rules.js`, `clock.js` | the connection, the tap judged at once and corrected by the server, the ticks of the server without a jolt. Nothing of the page in them: `test/relais.test.mjs` plays them against the real server |
| `lesson.js` | the same race without a server, slower: twelve seconds, once |
| `stage.js`, `people.js` | the camera, the glasses, and the gestures, computed from the ticks and not played from a file: they are exact on the beat |
| `spectators.js`, `crowd.js` | who watches, each with a place, a number and manners of their own, and the body they are given: no face twice while another is left. While one plays, `clears` says that the inhabitants of the campus rest |
| `screen.js`, `style.css`, `sounds.js` | the track of what is owed (`ahead` of `rules.js` says it before it is due), the words and the panel; the claps, scheduled ahead on `game.audio.ctx` and never when a message arrives |

A rematch is one message on the same connection: no `end`, no `init`. The level of the computers goes in the hello and in the rematch. The bodies are those the campus has loaded (`client/render/players.js`), so a game waits for them behind its own veil before it says hello to the server.

## How the next ones plug in

**The serves** (`tennis/`) are there: the model of a game one plays alone, without a server. `index.js` is all that is downloaded until one comes near the court: the campus counts its files (`tools/check/budgets.json`). `rules.js` is the whole game without a picture, played by its test; the star of the campus waits on the court even when nobody plays.

**Darts** (`flechettes/`). The target is in `game.scene` from `init`; `near` is true in front of it. Alone, there is no server to wait for: `play()` calls `game.enter()` at once, and the server only keeps the result. `film` looks at the target, the thumb aims and swipes in `game.root`. Against somebody: the same room as the relay, a turn each.

**Hide-and-seek** (`cache-cache/`). `walks = true`: the campus keeps the camera, the stick and its screen; `game.root` only adds a banner and the button « Trouvé ! ». The server of the campus already knows where everybody is, so the game is a state of the campus room rather than a room apart, as the bench press is.
