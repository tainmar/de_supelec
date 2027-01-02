// Plays a round like two real players, in two browsers with a slow network:  npm run playtest [-- --gpu]
//   Alice creates a game, buys, crosses the map and kills Bob; then the next round starts.
// It checks the phases, the kill feed and the errors. It does not judge the picture: open the screenshots it writes.
// --gpu: real windows, 1280x720, high quality. Without it, 320x180 in low quality, for machines that draw in software:
// 10-30 fps in a cloud container with 4 cores, and about a minute for the whole script.
// To test something else, change the end of the script. Needs Playwright, which is not a dependency of the game, and
// the server: npm run playtest builds it first.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];
const GPU = process.argv.includes('--gpu');
const [width, height, quality] = GPU ? [1280, 720, 'high'] : [320, 180, 'low'];
const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'playtest-'));

async function player(name, url) {
  const browser = await chromium.launch({ headless: !GPU });
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${name}: ${m.text()}`));
  page.on('response', (r) => r.status() >= 400 && problems.push(`${name}: ${r.status()} ${r.url()}`));
  await page.addInitScript((q) => localStorage.setItem('desupelec.settings', JSON.stringify({ quality: q })), quality);
  await page.addInitScript(() => localStorage.setItem('desupelec.guide', 'over')); // nobody comes to show them around
  await page.addInitScript(() => localStorage.setItem('desupelec.bots', 'none')); // these two only
  await page.goto(url + '/?cs&debug=1'); // cs: straight to the match menu. debug: exposes window.__S: read it, never write it
  await page.waitForSelector('#createBtn:not([disabled])');
  await page.fill('#nameInput', name);
  return { browser, page, x: width / 2, y: height / 2 };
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
    await p.page.screenshot({ path: path.join(shots, `${label}-${name}.png`) });
  }
};

// Routes on the École map, for walk(), in this direction only. A change to the map can block them.
// From any T spawn to the west and east CT spawns:
const START = [[896, 3488], [992, 3360], [1024, 2976]];
const WEST = [...START, [736, 2688], [704, 1120], [480, 864], [128, 832], [-736, 800], [-800, 736], [-1026, 560], [-1026, -300], [-1024, -704]];
const EAST = [...START, [1152, -192], [1216, -256], [1088, -800]];
// From any T spawn to site A:
//   [896,3488] [-96,3456] [-96,3264] [175,3260] [175,3365] [-60,3365] [-128,3456] [-384,3456] [-384,2720] [32,2304]
// From the west CT spawns to site B:
//   [-1024,-704] [-1010,-1175] [-1100,-1138] [-1220,-1130] [-1225,-1227] [-1400,-1227] [-1450,-1280] [-1450,-1420]
// To plant: Digit5, wait a second, hold the left button for 3 s. To defuse: aim at the bomb, hold KeyE for 10 s, 5 with the kit.

(async () => {
  // A new port each time: a server left over from an interrupted run would serve old code.
  const port = 20000 + Math.floor(Math.random() * 20000);
  const server = spawn('target/release/server', { cwd: path.join(__dirname, '..', '..'), env: { ...process.env, PORT: port, NODE_ENV: 'production' } });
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
    console.log('screenshots in ' + shots);
    console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : 'no problems');
    process.exit(problems.length ? 1 : 0);
  }
})();
