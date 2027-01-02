# de_supelec

The Supélec campus at Gif, in the browser: walk around it with the other visitors, among students and teachers who go about their day.
Somewhere in there, an old computer still runs a Counter-Strike-like multiplayer game on the **de_supelec** map, which began as a CS 1.6 map made by a student list in 2007. There is nothing to install.

**Play now: [supelec.procrastination.land](https://supelec.procrastination.land)**

## History

- **2007: the map.** *Enjoy* was a *liste BDE*, one of the teams of students who campaign to run the student union (BDE) of Supélec. They made **de_supelec**, a Counter-Strike 1.6 map of their school, and hung their own signs in it (`enjoy`, `teamenjoy`), next to one for BearingPoint.
- **3 December 2026: the browser game.** This repository starts with that map, played as it was: the first version read the original file directly. That file is no longer in the project, but it is still in the git history: [`maps/de_supelec.bsp`](https://github.com/tainmar/de_supelec/blob/cef6ff5d6b56764051ca16b42545393fe6644773/maps/de_supelec.bsp) ([download](https://github.com/tainmar/de_supelec/raw/cef6ff5d6b56764051ca16b42545393fe6644773/maps/de_supelec.bsp), 4.4 MB).
- **27 December 2026: a map of our own.** The signs [came down](https://github.com/tainmar/de_supelec/commit/23f6928d68757ef18a177694645bafc48345c6e2), the file was [decompiled into editable sources](https://github.com/tainmar/de_supelec/commit/6878db6ebde33c0c64da331a31eb1c4eaa6826f3), then [removed](https://github.com/tainmar/de_supelec/commit/db2e5fcc8881725adfc45ba5c0c16ed6965564f3). The library, the lecture theatres, the grounds and the halls of residence were added from there.
- **29 December 2026: the campus.** The site now [opens on a walk](https://github.com/tainmar/de_supelec/commit/db2a0215ddb7c84e7dc3918d404c20ed3ade49f6) among students and staff, and the Counter-Strike game moved to the old computer of the BDE.

## How to play

The game's interface is in French; its labels are quoted below as they appear on screen.

Open [the website](https://supelec.procrastination.land), choose a nickname and one of the 15 characters, and enter. The others see you as that character, and you keep it when you come back from a match or on your next visit. In a match, the teams keep their own looks. Everyone arrives on the same campus, with no team and no weapon (a second campus opens when 24 players are on the first).

Before the south entrance stands a gate to the campus of Rennes, on foot like here: press **E** (or the yellow button) in front of it, and again there to come back. Another one leads to the campus of Metz.

Whoever has never been here is met by a student with a football, who shows them the way to the gym and, on the way, each gesture when it is of use (`client/guide.js`, `crates/server/src/guide.rs`). **Passer**, beside each gesture, or X ends it, and it never comes back. The invite link of a match goes straight to it: the student comes afterwards, on the first walk on the campus. The link of a football match leads to the court without the student.

| Key | Action |
|---|---|
| WASD / ZQSD, Space, Ctrl or C | move, jump, crouch |
| Shift | sprint (on a phone: the runner button) |
| E | talk to someone, write to the player in front of you, use a door, a machine or a computer, take a slice of pizza at the stand of the cafeteria |
| 1 to 3 | answer somebody who asks a question (on a phone: the answers are buttons) |
| V | first person or third person |
| O | the quests, **Missions** (on a phone: the flag button; also in the Escape menu) |
| N / Tab / Enter or Y | large plan / who is there, and a game to propose to them / say something: it shows in a bubble above your head |

Nobody writes on the screen before one goes to them. One press of **E** and they say what they have to say, line after line, to the end; **Suite** only hurries them. Two friends answer together and take turns. Speak to somebody else, and the first conversation stops: one has a single one at a time.

The lines in `places/gif/lines.json`, and in `places/school-lines.json` those that any school could have, are fictional conversations inspired by memories of Gif in 2009–2010. Each array in `student`, `teacher` and `places` is one thing that somebody tells: a single story, whole, since one press gives all of it. In `chatter`, and in `between` for one place, two friends say one line each. `hours` is what they tell at one hour of the day of the campus (`day` in `places/gif/people.json`), `again` how they greet somebody they have already spoken to. Keep each line under 110 characters.

Some students ask a question instead, which one answers with one of two or three words: a tap on a phone, the keys 1 to 3 on a computer. They are in `places/gif/questions.json`: `at` are the places where it is asked (anywhere at Gif when there is none), `not_by` the year of those who would not ask it, `say` is the answer on the button (18 characters at most), `then` what they reply and `later` what they say when one comes back. `silence` is for whoever does not answer, and `deeds` what they say, once, of a match won, a quest finished or the old computer found.

The characters are the people one finds again at the same place: their alias, role, model and position `[x, y, floor, yaw]` are in `places/gif/characters.json`, with the name of the place where it has paths. With them one is **face to face**: the picture comes close, they wait, and what one answers changes what they say, there or later with somebody else. Three dots above a character mean that they have something new to say. **Partir**, or Escape, leaves at any time, and they go on from there when one comes back. What they say is in `places/gif/scenes.json`, and the stories one has begun are listed in **Missions** with what is left to do. `places/README.md` says how to write one. Restart the server after editing any of these files.

Keep campus anecdotes and club stories in the dialogue. The eight classroom blackboards in `client/render/boards.js` are for course material only. The current diagrams are provisional until examples from the period are available.

Janet hosts welcomes, performances and one lecture on electrical safety. Press **E** to enlarge the projection. The original slide in `client/render/safety.js` is an illustration of Joule heating. It assumes a fixed 1 kΩ resistor, a 230 V rms sinusoid for one second, and a homogeneous 70 kg body that retains all 52.9 J. With a [rounded specific heat estimate](https://pmc.ncbi.nlm.nih.gov/articles/PMC10274559/) of 3,000 J/(kg·K), the mean rise is about 0.25 mK. The model cannot predict local burns or cardiac effects. See [IEC 60479-1 on body impedance](https://webstore.iec.ch/en/publication/2219) and [INRS on electrical hazards](https://www.inrs.fr/dam/inrs/CataloguePapier/ED/TI-ED-6345.pdf).

### Quests

- **Gagner un match de Counter-Supélec**: be in the team that wins a match (16 rounds, or 5 in a short one) at the old computer, after at least 8 rounds in that team (3 in a short one) against somebody, not the computer, who was not away.
- **Gagner un match de foot**: be in the team that wins a football match in the Cratère, after playing at least the length of a half (2 minutes) of it. Beating the computer counts.
- **Gagner le Trophée Ricard**: be in the team that wins a [relay](#trophée-ricard), after at least six sips of one's own. Beating the computer counts.
- **Valider le tronc commun**: get more than 10/20 in each of the 8 exams. Press **E** in Mesny, Ferrié, Blondel or Boucherot to sit one. Each exam has 10 multiple-choice questions out of 15, 2 points each, nothing taken off for a mistake, as many attempts as needed. The correction comes with the grade.

The server draws the questions, grades the sheets and decides who won (`crates/server/src/quests.rs`, and `crates/play-server/src/room.rs` for football and the relay); the questions and their answers are in `crates/server/data/exams.json`, which is never served. The first answer of each line is the right one; choices are shuffled. The browser keeps the progress: without a [reserved nickname](#reserved-nicknames), it does not follow the player to another device, and someone who wants to cheat can edit it.

The 8 exams are named after courses of the first two years. Where the names come from:

| Exam | Source |
|---|---|
| Fondements de l'informatique | [a teacher's record](https://research.jacquet.xyz/teaching/resume/) of 2009 to 2013: *Fondements de l'informatique, structures de données et algorithmes*, first year |
| Électronique analogique, Signal et communications | [the courses](https://moychristophe.wordpress.com/cursus-supelec/) of somebody who taught there from 2005 to 2014, first and second year |
| Probabilités, Physique quantique, Signaux et systèmes | [the courses of a student](https://crteknologies.fr/auteur/pgm_supelec.php), from 2004 to 2006 by the CV on the same site, and the examples of [the Wikipedia article of about 2010](https://fr-academic.com/dic.nsf/frwiki/1478803) |
| Électrotechnique, Automatique | the same student, for whom the first one was *Principes et composants de l'électrotechnique*, and the headings of [the school's 2009-2010 brochure](https://fondationmoulayyoussef.com/documents/supelec.pdf) |

The questions are original and easy on purpose: a former student should answer them from memory on a phone, ten years later, without paper. What each exam covers is a guess, not the real syllabus. To add a quest, see `shared/quests.js`.

### Student lists and lipdub

In the corridor of the student clubs, panels show the *listes BDE* of every year from 1993 to 2017: the one that won and became the BDE, and the one that lost, the *BDL*. Face a year and press **E** (on a phone, the action button) to choose a list and watch its *choré*. In the opposite corridor, in the east wing, a screen plays the Supélec lipdub of 2010.

Names, years, results and video ids are in `shared/lists.js`. Up to 2013 they come from [a video of January 2014](https://www.youtube.com/watch?v=FHCrOXOQ3RQ) that presents every list. Who won in 2014, 2015 and 2017 was not found, and neither were the opponents of 2014 and 2015, nor some logos and videos: corrections are welcome. The videos stay on YouTube and play in its own player, which is only loaded once someone chooses to watch.

### Football in the Cratère

The Cratère is the sunken gym in the middle of the main building. Walk onto its court and press **E** (**Jouer au foot**). It is five a side: up to 4 people in each team, and the computer plays the goalkeepers and the empty places.

- Everybody connected is told, on the campus and in the matches of Counter-Supélec, and kick-off comes 30 seconds later, or as soon as everybody there has pressed **Commencer**: alone, at once. Until then, it is a warm-up that does not count.
- Alone against the computer, one chooses its level before each match: **Facile**, **Moyen** or **Difficile** (`crates/football/src/level.rs`). The choice is kept in the browser. With people on both sides, the computer plays at the second level for everybody. One can also join later, with **J**, with **E** in the gym, or with the link of the pause menu (`/?foot=CODE`). `/?foot` goes straight to the court, as `/?game=football` does: every mini-game has such an address.
- Two halves of 2 minutes. The end shows who scored and the best action (`crates/football-server/src/story.rs`), for 20 seconds; **Revanche** starts the next match at once. The ball bounces off the walls: no throw-in, no corner, no foul.
- Alone in a team, you control whoever is near the ball. With friends, each keeps their player until they press the button to change.
- Whoever is in the gym or at the railings above it sees the match being played.

| Phone | Keyboard and mouse | Gamepad | With the ball | Without it |
|---|---|---|---|---|
| left thumb | WASD / ZQSD or arrows | left stick | run | run |
| green button | J, Space or left click | A | pass, to whom the stick shows; hold to lob | change player, or ask a teammate for the ball |
| red button | K or right click | B | shoot; hold for more power | tackle |
| purple button | I, F or middle click | X | a move, see below | slide: further than a tackle, but one stays on the ground |
| yellow button | L or E | Y | through ball | hold to close the carrier down |
| **Sprint**, or push the stick past its rim | Shift | RB or RT | sprint | sprint |

Nobody loses the ball to an opponent who only stands there: it takes a tackle, or a goalkeeper. Letting go of the stick puts the body between the ball and the closest opponent, which stops a tackle but not a slide.

The move depends on where the stick is pushed, seen from the closest opponent (`crates/football/src/street.rs`): at them, the ball goes between their legs; to the side, past them; let go of or away from them, a roulette; in a sprint, over their head. Within 2 metres it leaves them behind and nobody can take the ball meanwhile. Further away, or the same move twice in a row, it gives nothing. The next one has to wait for about three seconds, during which the button is pale. Moves and won tackles fill the gauge of style of the team; when it is full, a shot held for half of the power or more is a super shot, and empties it.

A white ring shows who would get the pass, and a yellow one in the goal where the shot being held goes.

Someone who touches nothing for 10 seconds is played by the computer until they come back, and leaves the match after 5 minutes.

### Serves on the tennis court

Walk onto the tennis court and press **E** (**Défier la star du tennis**), or open `/?game=tennis`. Ten points, two balls for each, against the star of the campus, a left-hander in cut trousers who gets nearly everything back. One plays alone; only one's best number of aces is kept, in the browser (`client/games/tennis/`).

| | Phone | Keyboard and mouse |
|---|---|---|
| Effect: **À plat** is fast and needs a long ball, **Slicé** leaves to the left, **Lifté** is safe and jumps to the right | the three buttons | 1, 2, 3 |
| Gauge: hold, and let go in the green. Too early is slow, too late goes long | **SERVIR** | space, or the left button |
| Direction, while the gauge goes up, never before. Over the line is a fault | slide the same finger, or another | the mouse, or the arrows |

The star goes towards the side where one always serves, and one can see it: that is when to serve on the other.

### Trophée Ricard

A relay from the evenings of the students, for adults: two teams of three face each other over a table, two full glasses in front of each. The first drinks a glass, the second one, the third both of theirs, then the second and the first their other one. Nobody lifts their glass before the one of their neighbour has hit the table. The first team that has finished wins. The table is in the coopé, the bar of the poly: stand in front of it and press **E** (**Faire un relais**), or open `/?game=relais`.

- A track at the bottom of the screen shows the sips to come: each one travels to a ring, and is due when it is in it. Touch the screen anywhere then (click, or Space): the closer, the bigger the sip. The glass stays at the lips. The tap stays where the finger came down, before the ring or past it, with a word; a small sip says that it costs one more. Touch twice in the same beat and one chokes: the next sip is a tiny one.
- The end of a glass is a long gulp, a bar on the track: press when its head is in the ring, keep the finger (or Space) down, and let go when its end is in the ring. The glass is slammed on the table and the neighbour starts. On the beat, the team gains « élan », up to ×6: everybody drinks faster, from a sip every 46 ticks down to every 26. Let go too early or too late, or start the bar off the beat, and the élan is lost; the screen says which it was. From élan ×5 the throat is blocked (« Glotte bloquée ! »): a full glass is one single bar.
- One drinks alone for three, or shares the glasses with up to two friends; the empty places go to computers of level 1A, 2A or 3A. The end of a race offers a rematch and the link that invites.

### Away players

On the campus and in a match, someone who touches nothing (keyboard, mouse, screen) for 1 minute shows as **absent** to the others: above their head on the campus, next to their name on the Tab list and when aimed at in a match. After 5 minutes they are taken out, with a warning in the last 30 seconds. The delays are `awayAfter`, `idleKick` and `idleWarning` in `shared/constants.js`. The server keeps the time; the page only tells it, every 2 seconds at most, that something was touched, because movement commands arrive even when nobody is there.

### Counter-Supélec

The match game is not in the menu: it is on the old computer in the BDE (student union) room. Sit down in front of it with **E**. When you leave the match, you are back in front of the computer. An invite link still opens the match directly, and so does `/?cs`.

1. On the computer, choose a map under **Carte** (École or Résidences, see [Editing the map](#editing-the-map)), who takes the free places under **Places libres** and how long it lasts under **Durée**, then **Créer une partie** (create a game).
2. Copy the invite link (`/?r=CODE`) and send it. The others can also type the code, or pick the game under **Parties en cours** (games in progress) on the computer. Every game is listed there for all visitors, except those created with the **Partie privée** (private game) box. Everyone on the campus or in another match is also told when a game is created, private ones aside.
3. Choose a team: up to 6 players a side, 12 in a game. The match starts as soon as there is at least one player on each side (until then it is the warmup: players respawn and have $16,000).

The computer fills the free places, up to five a side, so that one can play alone. Three levels (*Ordi tranquille*, *sérieux* or *sans pitié*), or nobody (*Vides, entre amis*). Whoever joins takes the place of one of them. They are called Ampère, Fourier or Thévenin, and the scores say **Ordi** where the others have their ping. They go by ways computed ahead, buy, attack and defend the two sites, plant, defuse and miss. They only know what a player would see or hear (`crates/server/src/bots.rs`).

| Key | Action |
|---|---|
| WASD / ZQSD | move (physical keys are used, whatever the keyboard layout; **Clavier** in the Escape menu sets the keys that differ, such as M) |
| Space / Ctrl or C / Shift | jump / crouch / walk (silent) |
| Left click / right click | shoot / sniper scope, rifle zoom, USP and M4A1 silencer, Glock and FAMAS burst modes, heavy knife attack |
| R / G | reload / drop the weapon |
| E | hold to defuse, or tap while facing the cafeteria side door or a coffee machine to use it. On the campus walk, also opens and shuts the doors of the school |
| 1-5, wheel, Q/A | switch weapon, previous weapon |
| B / M / Tab | buy / team / scores |
| N | large plan: you, the quests left and the whole school, or in a match your teammates and the sites (the small one is always there, top left, or top right on a phone) |
| Enter or Y / U | chat with everyone / with your team |
| J | join the game that was just announced (press twice to leave a match for it) |
| Arrow keys | aim with the keyboard (useful if the mouse cannot be captured) |

Stuck in the scenery? **Je suis coincé** in the Escape menu puts you back where you were walking a moment ago, and asking again within a minute takes you to a spawn point. Once every 10 seconds, and not within 5 seconds of shooting or being shot.

### Weapons and equipment

Open **Explorer l’armurerie 3D** from the old computer's menu or visit `/client/arsenal.html?arme=famas`. Drag to rotate and scroll to zoom. **Vue en jeu** shows first-person animations for the same models used in matches. All 30 items are playable, including 24 firearms, a knife, the C4, three types of grenade and the shield.

- Press **B** to open the buy menu. **V** buys an HE ($300), **Y** a flashbang ($200) and **O** a smoke grenade ($300). Carry up to one HE, two flashbangs and one smoke.
- Press **4** to select a grenade, then press again to cycle. Hold the left mouse button to pull the pin and release to throw. The fuse starts on release.
- HE blasts can hurt the thrower. Turning away reduces flash intensity. Solid walls block the flash. Smoke spreads once the canister settles and hides player names.
- **B** then **D** buys a tactical shield for CTs ($2,200). It takes the primary slot and cannot be carried with dual Berettas. Press **G** to drop it.
- With a shield, right click raises or lowers it. Raising it slows movement and prevents shooting. Crouch to cover your legs. The sides and back remain exposed.

### On a phone or tablet

The same link works on mobile: the touch controls appear by themselves (`?touch=1` or `?touch=0` to force them on or off). The game is played in landscape.

| Gesture | Action |
|---|---|
| Left thumb | move: push a little to walk silently, all the way to run |
| Right thumb | aim by sliding, including from the shoot, jump and other buttons |
| **AUTO** | auto-fire: shoots when the crosshair stays on a visible enemy, at once from close, after a moment from afar (on by default, tap to turn it off) |
| Buttons | shoot, jump, crouch (stays on), reload, scope / silencer / burst, drop the weapon |
| Bottom bar | tap a weapon to take it |
| Small plan | tap it to open the large one: a finger moves it, two zoom, a tap closes it |
| **Poser** (plant) / **Désamorcer** (defuse) / cart | appear when they are useful; hold to plant or defuse |

- Auto-fire has a reaction time of 0.13 s up to 250 units, which grows to 0.35 s at 900, or 0.5 s with a sniper rifle. It shoots in bursts at long range, and never shoots at a teammate or through a wall. Sniper rifles wait until you are scoped in and standing still.
- Aim assist slows the view down near a visible enemy and gently pulls it towards them, only while a finger is on the screen. Both can be turned off in the pause menu of the match.
- Android switches to landscape full screen. The iPhone does not allow a web page to do so: use Share → "Add to Home Screen" to play in full screen.
- The resolution drops by itself if the phone cannot keep up.

The rules come from CS 1.6: freeze time, buying in the spawn zone, economy ($800 at the start, $300 per kill, increasing loss bonus), C4 bomb (planted in 3 s on sites A/B, explodes after 40 s, defused in 10 s, or 5 s with the kit), breakable windows, bottles and cups (those only to be looked at: they stop no bullet), marks of bullets that depend on the wall, weapons that can be picked up, no friendly fire. The first team to win 16 rounds wins the match, or 5 in a short match, chosen under **Durée** when the game is created.

## Running it locally

```bash
cargo run --release -p server   # http://localhost:3000
```

That is all it takes to play: the server is in Rust, and the page needs no build. Set the port with `PORT`. Files changed in `client/` and `shared/` are served at the next reload.

### Reserved nicknames

Playing needs no account. Someone who wants a nickname for themselves reserves it under the **Pseudo** field with an email address: a 6-digit code arrives, there is no password, and the browser stays signed in for a year. Nobody else can then play under that nickname, nor under one that looks the same (capitals, accents, spaces, letters of other alphabets).

This needs Postgres. Without `DATABASE_URL`, the game runs without accounts and the page does not mention them. With it, tables are created at startup, and codes are printed in the terminal unless `RESEND_API_KEY` and `EMAIL_FROM` are set:

```bash
DATABASE_URL=postgres://user:password@localhost/game cargo run -p server
TEST_DATABASE_URL=postgres://user:password@localhost/game cargo test   # otherwise the tests of accounts do nothing
```

What someone signed in achieves is kept there too: their quests follow them to another device, and **Classements** ranks the 20 best at Counter-Supélec (wins, then kills), football (wins, then goals, matches against the computer included) and exams (average over the 8 subjects). A match counts for those who played enough of it to deserve the quest, winners or not; one against the computer alone does not. What was achieved before reserving a nickname stays in the browser: the server has no proof of it.

The database never holds an address, only a hash of it made with `ACCOUNTS_KEY`. Losing that key means that nobody can sign in on a new device.

Node ≥ 22.15 is only for the tools: compiling the maps, importing models, and the tests of the code that runs in the browser.

```bash
npm install
npm test           # the server, the rules on both sides, networking, maps, touch aids, weapon pack
npm run check      # everything that needs no human nor graphics card: build, tests, bots over the maps, scenarios on an emulated phone, eleven views, budgets
npm run playtest   # two browsers play a round against each other (needs Playwright)
```

GitHub Actions runs the tests on pull requests that are ready for review, not on drafts. They do not draw the game: `npm run check` does, and [AGENTS.md](AGENTS.md) explains how to play a change before calling it done.

[docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) says how to put an agent to work here in five minutes; what is left to do is in [docs/progress/](docs/progress/README.md).

The website runs on Railway, described in `.railway/railway.ts` and built as `railpack.json` says, and every merge to `main` deploys it. The build ends with `server --compress`, which writes all but the pictures once in brotli in `bin/small/`: the server gives it to the browsers that read it, about a tenth less to download, and gzip to the others or where nothing was prepared. Games live in the server's memory, so there is a single server and a deployment ends the games in progress. A deployment therefore waits until nobody is in a match, for an hour at most (`.github/workflows/wait-for-matches.yml`), and changes to documentation, tests or workflows alone do not deploy. The server sends OpenTelemetry traces only when Railway provides the `OTEL_*` variables. `/health` gives the number of rooms, players and matches being played, and the version of the code that browsers run: it is also written in the page, so a page left open during a deployment, or opened again by the browser from its own cache, sees that it is old and loads itself again, once out of its game (`client/page.js`).

To take back a bad deployment: **Rollback** on an earlier deployment in Railway, which takes a minute and needs no build, then revert the commit on `main`.

### Weapon models

The game and armory load `/weapons.bin` automatically. The server serves the precompressed `models/weapons.bin.gz` from the repository. It includes 29 weapons and items, with hands and animation clips for the first-person view (`v_`), models held by other players (`p_`) and models on the ground (`w_`). Timings follow the game's simulation. The shield uses the game's own model. Built-in artwork remains available if the download fails.

To rebuild the shared pack, use Studio v10 files with embedded textures and animation sequences. Each weapon has its own folder, such as `ak47/v_ak47.mdl`, `ak47/p_ak47.mdl` and `ak47/w_ak47.mdl`. The Glock uses `glock18`.

```bash
node tools/import-models.mjs "/path/to/library" --public
npm test
```

For a local preview, omit `--public`, start the server and open [the AK-47 in first person](http://localhost:3000/client/arsenal.html?arme=ak47&vue=jeu). The optional `.local/models.bin` override is ignored by Git and served only to direct same-origin browser requests on loopback. Move that file out of `.local` and refresh to use the shared pack again.

## Architecture

- `places/` says what each place is, in one file that the page and the server both read: its maps and their zones, the names of its rooms, its gates, what the picture needs to know of it. The rest is the engine, which should run in any place. [`places/README.md`](places/README.md) says where to add something, and what of this school is still written in the engine.
- `crates/`, in Rust, is the server. It decides everything:
  - `sim/`: the rules both sides must agree on: map, collisions, movement, weapons, doors. It is the twin of `shared/`, which the browser runs to predict its own player without waiting for the network. `crates/sim/tests/parity.rs` runs both on the same random inputs and compares every result, constants included: change them together.
  - `server/`: 64 ticks/s, rooms by code, snapshots at 32 Hz, **lag compensation** (rewinds up to 400 ms), anti-speedhack (command credit), round, bomb and economy rules. `web.rs` answers requests and `files.rs` serves the files, `hub.rs` holds the rooms and `connection.rs` a player's WebSocket, `room.rs` runs a match, `bots.rs` the players of the computer in it, on the ways of `ground.rs`, `grenades.rs` the grenades and the shield, `quests.rs` the exams.
  - `football/` is the match in the Cratère: ball, players, goalkeepers, bots, rules. No dependency and no clock, so the browser runs the very same code to be ahead of the network: `npm run football` compiles it to `client/football/match.wasm`, which is committed. **Run it after any change to `crates/football/`**; the tests on GitHub check it.
  - `play-server/`: what every mini-game with its own rooms has in common: codes, places, who comes back after a cut, and the WebSocket. Its first lines describe what travels. A game is a `Game` (`room.rs`), which knows nothing of all that. `pace.rs` tells how far a browser has read, for football and for the rooms: a phone on a slow network gets fewer positions, but recent ones. `crates/server/tests/slow.rs` plays such a phone.
  - `football-server/`: the matches as such a game, 60 ticks/s, at `/foot`.
  - `relay/` holds the rules of the Trophée Ricard and `relay-server/` its tables, 60 ticks/s, at `/relais`. The page receives the numbers of the rules with the names of the players, and judges a tap at once with them (`client/games/relais/rules.js`); the state of the server then corrects it.
  - **A connection that breaks does not end the visit.** The welcome of the server brings a key that nobody else sees. When the network fails without a goodbye, the player keeps their place for a minute (`RULES.comeBack`): their body stays where it is, a computer plays football for them. `client/link.js` opens another connection, says `{ t: 'back', key }` and the same player goes on. It also does so when nothing has arrived for six seconds, and the screen says « Reconnexion… » after three. Closing the page or leaving through the menu is a goodbye: the place is free at once. Since nobody knows what arrived before the break, the server tells again the last events and words that were for them, with their tick or their number, and the page leaves out those it has had.
  - `campus.rs` is the room of the walk: no team, no weapon, no damage. `people.rs` moves the students and teachers. `town.rs` reads who they are, what the hour is (class, lunch, clubs, evening...), where they like to be then and what they say: all of it is in `places/<place>/people.json` and the files it names, described in `places/README.md`. `questions.rs` is what they ask, and what they know of each visitor. They exist on the server only, so all players see the same ones. The manager of the halls of residence waits in the CESAL office. They follow ways computed in advance (`maps/campus.paths.json`), which costs the server almost nothing.
- `shared/`, in JavaScript, is used by the browser, the map tools and the tests:
  - `constants.js`: rules, weapons and prices; `mapdata.js`: reads the compiled map, and gives the shape of its trees.
  - `collision.js`: moves a player's box or a bullet through the map's convex brushes, objects, ladders, bomb sites.
  - `pmove.js`: player movement ported from `pm_shared` (HL/CS 1.6): friction, air-strafing, steps, crouching, ladders, jump stamina.
  - `touch-assist.js`: touch aids (virtual stick, auto-fire, aim assist), the server makes no difference between players.
  - `campus.js`: what both sides need to know about the walk around the campus (speed, gestures, reach, the old computer, how one goes through a gate); `places.js`: what the files of `places/` hold, as the page and the tools use it. `maps.js` is another name for its maps.
  - `hitzones.js`: where a bullet hits a body; `doors.js`: the swing doors, on the campus walk only; `cafeteria.js`: the staff door, which slides, and the coffee machines.
  - `sim.js`: per-command simulation (movement and weapons) with the spread, recoil (`KickBack`) and accuracy of CS 1.6, on shared randomness.
- `client/`: `main.js` for the start, the loading of a map, the camera and the game loop, `state.js` for what every part reads (the settings, where the visitor stands), `stage.js` for the scene and what draws it, `others.js` for the other players, their corpses and the bomb, `lobby.js` for the lobby, the menus and the settings, `controls.js` for the keyboard, the mouse, the fingers and the chat, `network.js` for the messages of the server and the prediction, `page.js` for the back button and the version of the page, `hud.js`, `radar.js` and `audio.js`, `render/` for everything drawn, `objects/` for the [furniture](#objects), `seated.js` for what those on a chair do, `people.js` for the students and teachers (as many as the pictures leave time for: 9 to 24 on a phone; lighter bodies further away; `render/looks.js` gives each of them their own clothes, hair and build) and their bubbles, `chase.js` for the third-person camera, `touch.js` for the touch controls, `games/` for the mini-games of the campus (one folder each and one line in the list of `games/index.js`, the only file that `main.js` speaks to; `games/README.md` says what a game must do and what it is given), `football/` for the first of them, the match in the Cratère (`match.js` the network, `stage.js` the picture, with `kit.js` for the strips and the ball, `floor.js` for the floor and the shadows, `effects.js` for what flies; `controls.js` the hands), `arsenal.html` for the armory. It uses three.js, client-side prediction with reconciliation, interpolation of the other players (100 ms), precomputed lightmaps, photo materials (normal and roughness maps), bloom, ACES tone mapping, MSAA, animated characters, real sounds (CC0 recordings) and synthesized ones (WebAudio).
  - How many people come is counted with [Umami](https://umami.is), without cookies: one line at the end of `index.html`, and its address in `POLICY` (`crates/server/src/files.rs`), which lets the page load nothing else from elsewhere but the player of YouTube. The game does not wait for it, and plays the same where it is blocked.
  - The level of quality (`quality.js`) chooses itself until the player does, before entering or in the menu: high on a computer, medium on a phone or a slow computer, low on a phone short of memory. Phones close a page that takes too much of it without a word, mostly while the campus loads: the page leaves a mark while it arrives, and a visit that finds one starts in low quality, with smaller textures. `render/memory.js` lets go of the pictures and vertices that the graphics card has received; what changes after it is drawn must not go through it. The clothes are the heaviest pictures after the map: phones scale them down and send them all before anybody is seen, computers send those of each body, at full size, when somebody is about to be seen in them (`render/players.js`).
  - `/?bench` (`bench.js`) walks the camera through the campus, always the same way, for 45 seconds, then shows the frame rate, that of the slowest 1 %, the phone and how long each stage of the loading took. `/?bench=low`, `medium` or `high` measures one level. `/?bench=details` stands still in a few places and leaves out, one by one, the parts of high quality, or those of medium quality on a phone, to know what each of them costs. On a phone it begins and ends in the main hall: slower at the end, the phone is hot. It draws each picture four times in a row: a phone that keeps up shows nothing shorter than 16.7 ms. Only figures from real phones say whether the game is smooth. Open it over https: since iOS 27, Safari runs the JavaScript of plain http pages, such as those of a computer at home, [many times slower](https://bugs.webkit.org/show_bug.cgi?id=324968).
  - Medium and low draw the same places without reflections on the floors, grass or moving clouds. Their furniture and trees have fewer triangles, and those behind a wall are skipped (`render/occlusion.js`). Walls and players are never skipped that way: the answer comes a few frames late, and would show an enemy through a wall.

## Editing the map

The map is ours: its sources are in `maps/src/`, one `.map` file per zone (Valve 220 format, which opens in [TrenchBroom](https://trenchbroom.github.io) with the Half-Life profile). [`places/gif/place.js`](places/gif/place.js) says which zones make up each map:

| Map | File | Content |
|---|---|---|
| École (school) | `de_supelec.dsm` | The inside of the school, south and north doors shut. Match |
| Résidences (halls of residence) | `residences.dsm` | Residence I, residences A, B and C (one door each, on the side of the wood), the wood between them and the sports grounds. Match |
| Campus entier (whole campus) | `campus.dsm`, `campus.light` | Everything, both doors open. The one you arrive on. Its light is by Blender (see below); the one compiled here is apart, and only used when that is out of date |
| Campus de Rennes | `rennes.dsm`, `rennes.light` | The campus of Rennes, reached by the gate before the south entrance of Gif, or by `/?rennes`. About forty people live there. Its light is made like that of the whole campus |
| Campus de Metz | `metz.dsm`, `metz.light` | The campus of Metz, by the gate beside that one or by `/?metz`. Nobody lives there yet, and its light is that of `npm run map` |

To add a zone, add a file and list it in `places/gif/place.js`. Where two brushes share a surface, the zone listed first draws it: `salles` (student clubs, offices, rooms east of the gym) comes first, to lay its floors over the old ones.

```bash
npm run map                          # recompiles the four maps, lighting included
node tools/map/compile.mjs ecole     # a single map; --fast: without indirect lighting
node tools/map/paths.mjs             # the ways of the students and teachers, after compiling campus; those that still hold stay as they are; with `rennes`, those of Rennes
node tools/map/ways.mjs              # the ways of the computer's players in a match, after compiling ecole or residences; a test says when it was forgotten
npm run sight                        # what can be seen from where on the campus, so that phones draw nothing else; `MAP=rennes npm run sight` for Rennes
```

The lighting uses every core and takes nearly all the time: on 4 cores, the school alone took 2 minutes even with `--fast`.

- Rennes is to scale: 40 units to a metre, its floors at z = 17 and z = 185, `x = 40 X - 30000` and `y = 40 Y - 1600` for the metres X, Y of its plan. It lies far to the west of Gif in the same coordinates, so that what the page places at Gif by its coordinates never shows there. The gates between the two campuses are in `places/gif/place.js` and `places/rennes/place.js`, not in the maps: moving one computes nothing again.
- Metz is to scale too, with the same two floors: `x = 40 X - 65000` and `y = 40 Y`. What is known and what is guessed there is in [places/metz/README.md](places/metz/README.md).
- The plans of the real building are in [`docs/plans/`](docs/plans/README.md), with the position of each room in the game.
- Units: 1 ≈ 1 inch. Floors at z = 17 and z = 237. A new texture is declared in `maps/textures.json` (size) and drawn in `client/render/materials.js` or `textures.js`.
- A photo of `client/assets/tex/` or the clothes of a character (`client/assets/models/players/`) was changed: run `npm run pictures`, which makes the compressed copies that phones get (`.ktx2`, see `client/render/packed.js`). It needs `ktx`, of [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) 4.4; the game and its server do not. A test says when it was forgotten.
- The campus walk has finer materials than a match, chosen in `client/render/interior.js`, and trims (windows with depth, copings, skirting, nosings, kerbs) that `trim.js` finds by rule in the compiled map. Move a wall and they follow; players do not bump into them. The trims are there in every quality, the materials in medium and high quality only; `/?vitrine=0` leaves them out.
- Sides that are never visible: `NULL` texture. Walls that are invisible and only block players: `clip`. Furniture: `func_detail` entity. With `"solid" "0"`, it is drawn but players pass through it: use it on anything that barely sticks out of a wall (a painted door), otherwise players catch on it when they walk along the wall. Lamps: `light` entities; sun and sky: `light_environment`.
- Doors that open: one `func_door_rotating` entity per leaf, drawn shut, 3 units thick and flush with the wall on the side it opens to. `pivot` is its hinge (`x y`), `distance` the angle it opens by (degrees, counter-clockwise seen from above, a multiple of 90). The leaves of a double door share a `targetname`. They are in `portes.map`, for the campus walk only; `portes-fixes.map` has the leaves that never move, for the match in the school: a doorway of the school that gets a door goes in both.
- Trees: `env_tree` entities (`kind`: oak, pine or poplar; `height`), whose foliage is drawn by the client. Outdoor surfaces: `luxel` in `textures.json` spaces out the light samples.
- Furniture, cars, belongings: `env_prop` entities, see below. Their collisions are `func_detail` blocks in `NULL` texture.
- The mirror of the weight room (`muscu-td.map`) is a drawn texture in the map. `render/world.js` lays a real reflection over it, smaller on a phone, at the coordinates of `MIRROR`: move both together. It only draws what is in its room, and in line with its open door.
- `test/map.test.mjs`, `campus.test.mjs`, `residences.test.mjs`, `rennes.test.mjs` and `metz.test.mjs` check that the compiled maps are up to date, have no holes and can be walked through.

The light of the campus walk is computed by Blender: run `npm run light` after a change to the campus or to the trims, `MAP=rennes npm run light` for Rennes. [docs/GRAPHICS.md](docs/GRAPHICS.md) says how the campus is drawn, and what to compute again after which change.

## Objects

Furniture, belongings and cars are modelled in code in `client/objects/`, one file per family. Browse them at `/client/objets.html` on a running server: each object turns around, with its variants, its size and its number of triangles.

- `index.js` lists the families and explains what a card holds (name, variants, drawing function). `afar` is for what a room or a car park has many of: from that far, a phone draws a simpler model, where `m.afar` is true. `part` draws the heaviest ones in smaller groups, for only the nearest to be whole.
- What a bullet can break in a match is modelled inside `m.fragile(…)` (`cup()` and `bottle()` of `small.js`). A new texture of wall that is neither plaster nor concrete is named in `client/render/marks.js`, which chooses the mark a bullet leaves on it.
- `shape.js` has the modelling tools (rounded boxes, tubes, turned shapes, free surfaces; fewer triangles on phones, fewer still in low quality), `colors.js` the plain colours, `small.js` what stands on tables and shelves. Textured materials are in `FURNITURE`, in `client/render/materials.js`.
- To improve an object, edit its function and reload the catalogue: it changes everywhere in the maps, which need no recompiling.
- To add one, write its function and its card, then place it in a zone with an `env_prop` entity: `kind` (name of the card), `origin`, `angles` (`0 yaw 0`; on a slope, the first one leans it across and the last one along itself), `look` (variant). For what stands on a counter, keep the origin on the floor and give the counter's top as `height`. Add the `NULL` block if players should bump into it. In a room without a window, `seenfrom` tells from which boxes of space it can be seen at all (`x0 y0 z0 x1 y1 z1`, separated by commas): it is not drawn from anywhere else.

## Credits and licences

- **de_supelec** map: CS 1.6 map made in 2007 by the BDE list Enjoy (see [History](#history)), provided by the owner of this repository. The original WAD textures (including `supelec.wad`) are not available: the signs (Cafet', RU, logo…) are redrawn procedurally.
- Campus materials (`client/render/campus.js`: stone floor, slatted ceiling, coloured panels, wood, floors) and the hall mural: redrawn procedurally, with the "Lipdub Supélec 2010" and the music video of "Computer Camp Love" by Datarock as visual references. No image from these videos is used.
- Logos of the student lists (`client/assets/listes/`): they belong to the lists that drew them, and are not under a free licence. Taken from the videos of these lists on YouTube and from their channels. The dances and the lipdub are played from YouTube, not copied.
- Plans in `docs/plans/`: [CentraleSupelec/maps](https://github.com/CentraleSupelec/maps), **MIT**. Not served with the game.
- Photo textures, **CC0 1.0**:
  - [ambientCG](https://ambientcg.com): Tiles043, WoodFloor051, Concrete034, Metal032, Grass004 (`lawn`), Concrete040 (in `minerals`);
  - [Poly Haven](https://polyhaven.com): corrugated_iron, metal_plate, painted_plaster_wall (`plaster`), asphalt_02 (`asphalt`), gravel_floor (`gravel`), bark_brown_02 (`bark`), forrest_ground_01 (`undergrowth`), asphalt_05 (`tarmac`), plastered_wall_04 (`precast`), beige_wall_001 (`emulsion`), marble_01 (cut into strips: `travertine`), and the HDR sky `kloofendal_48d_partly_cloudy_puresky`.
  - `redconcrete`, `precast`, `emulsion`, `stonestrips` and `minerals` are made from these scans by `node tools/textures/build.mjs <folder>`.
  - The `.webp` files are for computers, for the phones whose card does not read ASTC, and what the `.ktx2` ones are made from.
- Players, students and teachers: avatars and the walking, running, standing, sitting and talking animations of the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), **MIT**, Copyright (c) 2020 Microsoft (notice in `client/assets/models/players/LICENSE.md`). The files of the game are made from a copy of the library by `node tools/characters/build.mjs <copy>`, which needs ffmpeg. After each change of a body: its lighter versions by `node tools/characters/lighter.mjs`, where its clothes and its hair are (`regions.webp`) by `node tools/characters/regions.mjs`, the pictures of the menu (`client/assets/looks.webp`) by `node tools/characters/portraits.mjs`, and last, folded to be lighter to download, by `node tools/characters/fold.mjs`.
- Crouching, jumping and dying animations: "Animated Base Character" by [Quaternius](https://quaternius.com), via [poly.pizza](https://poly.pizza/m/cwYvO5UauX), **CC-BY 3.0** (attribution: Quaternius), carried over to the skeleton of the avatars.
- Weapon models, hands, textures and animations (`models/weapons.bin.gz`): converted from a Counter-Strike 1.6 Studio v10 library. They belong to **Valve** and are not under a free licence.
- Fallback weapons: models by [Quaternius](https://quaternius.com) via poly.pizza, **CC0 1.0** (assault rifles, sniper rifle, submachine gun, pistols, knife).
- Sounds, **CC0 1.0**, all from [OpenGameArt](https://opengameart.org): gunshots from "The Free Firearm Sound Library" (bart), reloads (SpringySpringo, zer0_sol, BMacZero), footsteps (qubodup, "Fantozzi's Footsteps"), glass (TinyWorlds), explosion (TinyWorlds), knife (remaxim). The other sounds are synthesized, except the brass band.
- The brass band of the « Trophée Ricard »: [240525_154001_FR_Brass_band_in_public_garden](https://freesound.org/s/738124/) by Kevin Luce (kevp888), **[CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/)**. The Fanfare de Nanterre plays "Bella ciao", a traditional tune. Cut and stretched to the pace of the game by `node tools/sound/band.mjs <recording>`.
- [three.js](https://threejs.org) (MIT), copied into `vendor/` by `node tools/vendor-three.mjs`.
- The Supélec logo, redrawn, belongs to its owner (now CentraleSupélec); it is only used as decoration.
- Counter-Strike is a trademark of Valve. This project is not affiliated with Valve or endorsed by it. The weapon models listed above are Valve’s.
