# AGENTS.md

de_supelec is the Supélec campus in the browser: a shared walk among students and staff, and a multiplayer CS-like opened from an old computer on it. Authoritative Node server, three.js client, simulation code shared by both. Architecture, controls and history are in `README.md`.

Merging to `main` deploys the website and ends the games in progress. The deployment waits for matches to end, for an hour at most, but not for people walking on the campus. Look at `/health` before merging.

## The rule: play the game before you say it works

**A change to the game is not done until you have played it in real conditions, as defined below, and looked at the result.** This applies to every change in `client/`, `server/`, `shared/` or `maps/`, however small.

`npm test` passing is not enough. From `client/`, the tests only load `feel.js` (step and landing smoothing) and `render/studio.js` (the weapon pack), never the page itself, so rendering, input, HUD, audio and prediction as the player experiences them have no automated coverage. This repo has already had to fix all of these, and none of them can make the suite fail:

| Bug | Commit |
|---|---|
| Floors and walls missing: 1,696 faces drawn back to front | `3937707` |
| Large rooms rendered black | `8930a67` |
| Pistols pointing backwards | `c3be0a9` |
| Clicks shorter than a frame ignored | `a9cb57f` |
| Bullets not coming out of the gun | `aab9fda` |

If you could not test in real conditions, say so and say what is unverified. Never write "tested" for something you only ran `npm test` on.

## Real conditions

All of these at once:

1. **Real server.** `NODE_ENV=production node server/index.js`, started after your last edit. In production mode files are cached in memory, so a running server keeps serving the old client.
2. **Real client.** The actual page in a real browser with WebGL. Not a Node bot, not `Room` driven from a script.
3. **Two players or more, on opposite teams,** each in its own browser process. One creates the game, the other joins with the code or the invite link. Do not use two tabs of one window: the game loop stops in a hidden tab.
4. **Real inputs.** Keyboard and mouse events, with the pointer captured. No writing to `__S`, no hand-made WebSocket messages, no teleporting.
5. **Real network.** 40 ms each way plus 10 ms of jitter, through the proxy below. Localhost has no latency and hides prediction, interpolation and lag compensation bugs.
6. **A real round.** Lobby, team, freeze time, buy, fight, end of round, start of the next one. State that is not reset between rounds only shows up in the second round.
7. **Both screens checked.** What the player who acts sees, and what the other player sees. They run through different code (prediction on one side, snapshots and events on the other).
8. **A playable frame rate.** 40 fps or more on both clients, shown at the top left of the HUD. Below that, a computer in high quality switches itself to low after 6 s and a phone lowers its resolution, and you cannot judge how the game feels.

### Without a GPU (cloud containers)

Chromium falls back to software rendering, so condition 8 cannot be met. Measured on 4 cores on 29 December 2026, École map, low quality:

| Window | fps |
|---|---|
| 640x360, 1 player | 3-6 |
| 320x180, 1 player | 2-10 |
| 320x180, 2 players | 2-8 |

At `e3b2eb2`, before the renderer was reworked on 27 December, the same machine ran 320x180 at about 50 fps, and a smaller window no longer helps. Below 4 fps the client also slows down: it never simulates more than 0.25 s per frame, so a player at 2 fps moves at half speed.

- Play at 320x180 in low quality. The HUD and the small plan cover much of the picture at that size; that is not a bug.
- Expect a round to take minutes. Wait for frames, not for milliseconds: a script that polls faster than the client draws believes the player is stuck.
- Take the screenshots you judge visuals on at 1280x720 in high quality, standing still: `page.setViewportSize({ width: 1280, height: 720 })`, then `page.selectOption('#qualityInput', 'high', { force: true })`, then wait for several frames.
- Smoothness, mouse feel, frame rate, sound and animation timing **cannot be verified there**. List them in your report for a human to check on a machine with a GPU.
- The displayed ping includes frame time: at 2 fps, expect 600-1,500 ms for an 80-100 ms connection.

## Test strategy

Go through the levels in order. Each one catches what the previous one cannot.

| Level | What | Catches | When |
|---|---|---|---|
| 1 | `npm test` (about 13 s) | Rules, economy, movement, hit registration, protocol, prediction matching the server, maps up to date and without holes, campus people, touch aids, weapon pack | Every change |
| 2 | A new test in `test/`, in `game.test.mjs` for the rules and the weapons | The bug coming back | Every bug fix in `shared/` or `server/`. It must fail before the fix |
| 3 | A round in real conditions | Everything between the code and the player | Every change to the game |
| 4 | Screenshots, opened and looked at | Black rooms, holes, backwards or floating models, unreadable HUD | Every change to what is drawn |
| 5 | Human playtest | Feel, sound, frame rate, 12 players, a real internet connection | Before a release, and whenever you had no GPU |

Do not skip or loosen a test to get a green run.

### The standard round (level 3)

1. Alice creates a game; Bob joins with the code. Alice picks T, Bob picks CT. Both see the round start.
2. Alice buys a weapon during freeze time. Her money and weapon update; Bob sees the weapon in her hands.
3. Alice crosses the map to Bob. She does not get stuck or snap back. The routes below no longer cross any glass: have her shoot a window on the way, or step 5 does not check them.
4. Alice kills Bob. Both see the kill feed and the new score; Bob sees his death screen.
5. The next round starts: Bob is alive, windows are repaired, corpses are gone, money is right.
6. No page error, no failed request, nothing on the server's stderr.

### Then test what you changed

| Changed | Also play |
|---|---|
| `shared/sim.js`, weapons in `shared/constants.js` | Each weapon concerned: first shot after spawning, first shot after a weapon switch, spray, reload, right click, drop and pick up. Shoot at a standing and at a moving player |
| `shared/pmove.js`, `shared/collision.js` | Walk, jump, crouch, stairs, ladders, glass, both routes to the sites. Compare with and without latency |
| `server/room.js` | Every way to end a round: elimination, explosion, defuse, time. Then a player leaving mid-round while carrying the bomb |
| `server/equipment.js` | Each grenade: thrower, enemy and teammate, in the open and behind a wall. The shield raised, lowered, crouched, and shot from behind |
| `server/index.js` | Create, join, wrong code, reload the page mid-round, two rooms at once |
| `client/main.js` | Create, join, every menu, chat, spectating after death, losing and recapturing the mouse |
| `client/touch.js`, `shared/touch-assist.js` | A match with one player on `?touch=1` against one with a mouse: stick, aim, AUTO, buying and planting by touch |
| `client/render/` | Screenshots in first person and from the other player's view, of both spawns, both sites and the courtyard, in high and low quality |
| `server/campus.js`, `server/people.js`, `client/people.js`, `client/chase.js` | The walk, from the home page without `?cs`: arrive, talk to someone, bump into someone twice, find the computer of the BDE, create a match, leave it and come back in front of the computer. Then join with an invite link |
| `client/objects/` | The object in the catalogue, `/client/objets.html`, then where it stands on the map |
| `client/arsenal.*`, `models/`, `tools/import-models.mjs` | The armory, `/client/arsenal.html`, then the weapon in a match: in hand, held by the other player, on the ground |
| `shared/cafeteria.js` | The staff door and a coffee machine, seen by both players, then the next round |
| `client/audio.js` | No loading error in the console. A human has to listen |
| `shared/mapdata.js`, `maps/`, `tools/map/` | Run `node tools/map/paths.mjs` if campus changed. Both spawns, both sites, all the routes below |

A change in `shared/` runs on both sides. If the server and the client disagree, the player snaps back: play it with latency.

## How to run it

```bash
npm install
npm test
```

Playwright and Chromium are preinstalled in Claude cloud containers. Elsewhere: `npm install --no-save playwright && npx playwright install chromium`. On a machine with a GPU, use `headless: false`, 1280x720 and `quality: 'high'`, and check the fps.

Put these two files in a temporary directory, not in the repo, and run them from the root of the repo with `node <dir>/real.cjs`.

`lag.mjs`, the network proxy. It keeps one queue per direction on purpose: one timer per chunk reorders bytes and corrupts downloads. Chromium's own network throttling is not a substitute; it did not give a usable delay on the WebSocket.

```js
// node lag.mjs <listen> <target> [oneWayMs] [jitterMs]
import net from 'node:net';
const [listen, target, ms = 40, jitter = 10] = process.argv.slice(2).map(Number);
function pipe(from, to) {
  const q = [];
  let last = 0;
  const drain = () => {
    while (q.length && q[0].at <= Date.now()) { const { d } = q.shift(); if (d) to.write(d); else to.end(); }
    if (q.length) setTimeout(drain, Math.max(1, q[0].at - Date.now()));
  };
  const push = (d) => {
    last = Math.max(last, Date.now() + ms + Math.random() * jitter);
    q.push({ at: last, d });
    if (q.length === 1) setTimeout(drain, ms);
  };
  from.on('data', push);
  from.on('end', () => push(null));
  from.on('error', () => to.destroy());
}
net.createServer({ allowHalfOpen: true }, (c) => {
  const s = net.connect({ port: target, host: 'localhost', allowHalfOpen: true });
  c.setNoDelay(true); s.setNoDelay(true);
  pipe(c, s); pipe(s, c);
}).listen(listen);
```

`real.cjs`, two players and the standard round, in a few minutes without a GPU. It checks phases, kill feed and errors, and prints money and scores for you to check. It does not judge what is on screen: open the screenshots it writes next to itself. Then adapt the end to what you changed.

```js
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const path = require('node:path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

async function player(name, url) {
  const browser = await chromium.launch({ headless: true });
  const page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${name}: ${r.status()} ${r.url()}`));
  await page.addInitScript(() => localStorage.setItem('desupelec.settings', JSON.stringify({ quality: 'low' })));
  await page.goto(url + '/?cs&debug=1'); // cs: straight to the match menu. debug: exposes window.__S: read it, never write it
  await page.waitForSelector('#createBtn:not([disabled])');
  await page.fill('#nameInput', name);
  return { browser, page, x: 160, y: 90 };
}
const enter = async ({ page }, code) => {
  if (code) await page.fill('#codeInput', code);
  await page.click(code ? '#joinBtn' : '#createBtn');
  await page.waitForSelector('#teamMenu:not(.hidden)');
  return (await page.inputValue('#inviteLink')).split('r=')[1];
};
const state = ({ page }) => page.evaluate(async () => {
  await new Promise(requestAnimationFrame); // a new frame each time: at 2 fps, polling faster than frames looks like being stuck
  const me = __S.pred, foe = [...__S.bodies.values()].find((b) => b.visible && b.pos)?.pos;
  const eye = me && [me.origin[0], me.origin[1], me.origin[2] + me.viewOfs];
  const text = (id) => document.getElementById(id).textContent;
  return { phase: __S.game?.ph, round: __S.game?.rn, bomb: __S.game?.b.s, alive: __S.alive, pos: me?.origin, eye, weapon: me?.weapon,
    yaw: __S.yaw, pitch: __S.pitch, foe, sees: !!(eye && foe) && __S.world.traceLine(eye, foe).fraction === 1,
    hp: text('hpVal'), money: text('money'), score: text('scoreCT') + '-' + text('scoreT'), feed: text('killfeed'), net: text('netinfo') };
});
// Default sensitivity: 0.055 degrees per pixel. The client ignores a single move of more than 800 px.
async function aim(p, s, to) {
  const d = to.map((v, i) => v - s.eye[i]), deg = 180 / Math.PI;
  const turn = ((Math.atan2(d[1], d[0]) * deg - s.yaw) % 360 + 540) % 360 - 180;
  let dx = -turn / 0.055;
  const dy = (-Math.atan2(d[2], Math.hypot(d[0], d[1])) * deg - s.pitch) / 0.055;
  for (; Math.abs(dx) > 700; dx -= Math.sign(dx) * 700) await p.page.mouse.move(p.x += Math.sign(dx) * 700, p.y);
  await p.page.mouse.move(p.x += dx, p.y += dy);
  return Math.abs(turn);
}
const click = async (p) => { await p.page.mouse.down(); await p.page.mouse.up(); };
// Walks through [x, y] points, or [x, y, 'crouch']. Stops to turn and slows down near a point: at a low
// frame rate, running through corners ends in the furniture. When blocked: shoots (glass), then jumps.
async function walk(p, route, until = () => false) {
  let last = null, blocked = 0;
  const end = Date.now() + 110000, held = new Set();
  const hold = async (key, on) => { // only sends changes: every event costs a frame
    if (held.has(key) === on) return;
    held[on ? 'add' : 'delete'](key);
    await p.page.keyboard[on ? 'down' : 'up'](key);
  };
  for (let i = 0; i < route.length;) {
    const s = await state(p);
    if (!s.pos || until(s)) break;
    if (blocked > 80 || Date.now() > end) throw new Error(`stuck at ${s.pos.map(Math.round)} going to ${route[i]}`);
    const left = Math.hypot(route[i][0] - s.pos[0], route[i][1] - s.pos[1]);
    if (left < 24) { i++; continue; }
    const turning = await aim(p, s, [route[i][0], route[i][1], s.eye[2]]) > 25;
    await hold('KeyW', !turning);
    await hold('ShiftLeft', left < 90);
    await hold('KeyC', !!route[i][2]);
    blocked = !turning && last && Math.hypot(s.pos[0] - last[0], s.pos[1] - last[1]) < 1 ? blocked + 1 : 0;
    last = s.pos;
    if (blocked >= 4) await click(p);
    if (blocked >= 12 && blocked % 6 === 0) await p.page.keyboard.press('Space', { delay: 60 });
    await sleep(40);
  }
  for (const key of ['KeyW', 'ShiftLeft', 'KeyC']) await hold(key, false);
}
const wait = async (p, ok, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (ok(await state(p))) return;
  throw new Error('timeout waiting for ' + ok);
};
const report = async (label, players) => {
  for (const [name, p] of Object.entries(players)) {
    const { phase, round, hp, money, score, weapon, feed, net } = await state(p);
    console.log(label, name, JSON.stringify({ phase, round, hp, money, score, weapon, feed, net }));
    await p.page.screenshot({ path: path.join(__dirname, `${label}-${name}.png`) });
  }
};

// From any T spawn to the west and east CT spawns, on the École map.
const START = [[896, 3488], [992, 3360], [1024, 2976]];
const WEST = [...START, [736, 2688], [704, 1120], [480, 864], [128, 832], [-736, 800], [-800, 736], [-1026, 560], [-1026, -300], [-1024, -704]];
const EAST = [...START, [1152, -192], [1216, -256], [1088, -800]];

(async () => {
  // A new port each time: a server left over from an interrupted run would serve old code.
  const port = 20000 + Math.floor(Math.random() * 20000);
  const server = spawn('node', ['server/index.js'], { env: { ...process.env, PORT: port, NODE_ENV: 'production' } });
  server.stderr.on('data', (d) => problems.push('server: ' + d));
  const lag = spawn('node', [path.join(__dirname, 'lag.mjs'), port + 1, port, 40, 10], { stdio: 'inherit' });
  process.on('exit', () => { server.kill(); lag.kill(); });
  await sleep(1500);
  let players = {};
  try {
    const [Alice, Bob] = await Promise.all(['Alice', 'Bob'].map((n) => player(n, `http://localhost:${port + 1}`)));
    players = { Alice, Bob };
    await enter(Bob, await enter(Alice));
    await Alice.page.click('[data-team="T"]');
    await Bob.page.click('[data-team="CT"]');
    await wait(Alice, (s) => s.phase === 'freeze' && s.alive);
    await Alice.page.keyboard.press('KeyB'); await Alice.page.keyboard.press('Digit3'); await Alice.page.keyboard.press('KeyB'); // Desert Eagle
    await wait(Alice, (s) => s.phase === 'live');
    await report('1-live', players);

    const near = (s) => s.sees && Math.hypot(s.foe[0] - s.pos[0], s.foe[1] - s.pos[1]) < 350;
    const bob = (await state(Bob)).pos;
    await walk(Alice, [...(bob[0] < 0 ? WEST : EAST), bob], near);
    for (let i = 0; i < 40; i++) {
      const s = await state(Alice);
      if (s.phase !== 'live' || !s.foe) break;
      await aim(Alice, s, [s.foe[0], s.foe[1], s.foe[2] + 10]);
      await sleep(150); await click(Alice); await sleep(150);
    }
    await wait(Bob, (s) => s.phase === 'over', 3000);
    await report('2-kill', players);
    if (!(await state(Alice)).feed.includes('Bob')) problems.push('Alice does not see the kill');
    await wait(Bob, (s) => s.round === 2 && s.phase === 'freeze' && s.alive);
    await report('3-next-round', players);
  } catch (e) {
    problems.push(e.message);
    await report('failure', players);
  } finally {
    for (const p of Object.values(players)) await p.browser.close();
    console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : 'no problems');
    process.exit(problems.length ? 1 : 0);
  }
})();
```

### Routes

Game coordinates on the École map, usable as they are with `walk()`, in this direction only: walked backwards, some corners block. The T routes work from every T spawn. All were replayed with the game's movement code on 29 December 2026; a change to the map can block them again.

| Route | Points |
|---|---|
| T spawn to CT spawns | `WEST` and `EAST` above. No glass in the way |
| T spawn to site A | `[896,3488] [-96,3456] [-96,3264] [175,3260] [175,3365] [-60,3365] [-128,3456] [-384,3456] [-384,2720] [32,2304]` |
| West CT spawns to site B | `[-1024,-704] [-1010,-1175] [-1100,-1138] [-1220,-1130] [-1225,-1227] [-1400,-1227] [-1450,-1280] [-1450,-1420]`. Follows the aisle between the tables |

To plant: stand on the site as the bomb carrier, press `Digit5`, wait a second, hold the left button for 3 s. To defuse: aim at the bomb and hold `KeyE` for 10 s, or 5 s with the kit.

## Reporting

End your work with:

- what you played: number of players, latency, fps, and the scenario;
- what you saw on each screen, with the screenshots;
- problems found, including the ones your change did not cause;
- what you could not verify, and why.
