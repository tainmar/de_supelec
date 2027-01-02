// A phone, as Chrome emulates it, in front of a server whose time goes on by hand. See inject.js for what "by hand" means.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inject } from './inject.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// CHROME, or the one Playwright wants, or any other it has installed.
export function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const wanted = chromium.executablePath();
  if (fs.existsSync(wanted)) return wanted;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), '.cache/ms-playwright');
  const others = fs.existsSync(cache) ? fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => b.split('-')[1] - a.split('-')[1]) : [];
  const found = others.map((d) => path.join(cache, d, 'chrome-linux64/chrome')).find((f) => fs.existsSync(f));
  if (!found) throw new Error('No Chrome for the tests. Install one with: npx playwright-core install chromium');
  return found;
}

const freePort = () => new Promise((ok, no) => {
  const s = net.createServer().on('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

// seed: null for the real clock. root: another copy of the game, to compare with.
export async function startServer({ seed = 1, root = ROOT } = {}) { // always this server, on the files of root
  const port = await freePort(), said = [];
  const proc = spawn(path.join(ROOT, 'target/release/server'), seed === null ? [] : ['--test', String(seed)], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', (d) => said.push(String(d)));
  const stop = () => proc.kill();
  process.on('exit', stop);
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    if (proc.exitCode !== null || i > 200) throw new Error('the server does not start: ' + said.join(''));
    if (await new Promise((ok) => http.get(url + '/health', (r) => { r.resume(); ok(true); }).on('error', () => ok(false)))) break;
    await sleep(50);
  }
  return { url, seed, said, stop, pid: proc.pid };
}

// Drawing by the processor, a browser gains little beyond four cores. But Chrome takes a thread on each core there is, and
// those that wait keep it busy: several browsers would slow each other down. On Linux, each place has its own four cores.
export const SHARE = 4;
function coresOf(place) {
  const all = /Cpus_allowed_list:\s+(\S+)/.exec(fs.readFileSync('/proc/self/status', 'utf8'))[1].split(',').flatMap((range) => {
    const [first, last = first] = range.split('-').map(Number);
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  });
  return Array.from({ length: SHARE }, (_, i) => all[(place * SHARE + i) % all.length]).join();
}

// gpu: the graphics card of this computer. Otherwise everything is drawn by the processor, the same way everywhere.
// place: a number of its own for each of the browsers that are open together.
export function launch({ gpu = false, place = 0 } = {}) {
  const apart = !gpu && fs.existsSync('/usr/bin/taskset');
  const angle = process.platform === 'darwin' ? 'metal' : 'gl-egl';
  return chromium.launch({
    executablePath: apart ? path.join(ROOT, 'tools/check/chrome.sh') : findChrome(),
    env: { ...process.env, ...(apart && { CHECK_CHROME: findChrome(), CHECK_CORES: coresOf(place) }) },
    args: gpu ? ['--headless=new', '--use-gl=angle', '--use-angle=' + angle, '--ignore-gpu-blocklist'] : ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    ignoreDefaultArgs: ['--headless'],
  });
}

export class Phone {
  // query: as in the address of the page. sharp: pixels drawn per point of the screen. newcomer: nobody has shown them around yet.
  static async open(browser, server, { query = '', width = 844, height = 390, sharp = 1, quality = 'medium', touch = true, newcomer = false, bots = 'none' } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: sharp, isMobile: touch, hasTouch: touch, locale: 'fr-FR' });
    const page = await context.newPage(), phone = new Phone();
    Object.assign(phone, { context, page, server, width, height, fingers: new Map(), problems: [], bytes: 0, requests: 0, coming: new Set() });
    page.on('dialog', (d) => d.accept().catch(() => {})); // "Leave this page?" Yes
    page.on('pageerror', (e) => phone.problems.push('error: ' + (e.stack ?? e.message)));
    // the last one: a slow computer took more than five seconds to load after the finger, too long for a full screen
    // KHR_parallel_shader_compile: a computer without a graphics card has none, three.js then prepares the shaders one after the other
    // the count of visitors comes from elsewhere: without internet the game is the same
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/^https:\/\/umami-/.test(m.location().url) && !/GPU stall|GL Driver Message|KHR_parallel_shader_compile extension not supported|'requestFullscreen'.* user gesture/.test(m.text()) && phone.problems.push(`${m.type()}: ${m.text()}`));
    page.on('response', (r) => r.status() >= 400 && phone.problems.push(`${r.status()} ${new URL(r.url()).pathname}`));
    phone.cdp = await context.newCDPSession(page);
    await phone.cdp.send('Network.enable');
    phone.cdp.on('Network.requestWillBeSent', (e) => { if (e.type !== 'Script') phone.coming.add(e.requestId); }); // nobody says when that of a worker has come
    phone.cdp.on('Network.loadingFailed', (e) => { phone.coming.delete(e.requestId); });
    phone.cdp.on('Network.loadingFinished', (e) => { phone.coming.delete(e.requestId); phone.bytes += e.encodedDataLength; phone.requests++; });
    await page.addInitScript(inject, { seed: server.seed });
    await page.addInitScript((q) => { if (!q || sessionStorage.checked) return; sessionStorage.checked = 1; localStorage.setItem('desupelec.graphics', q); localStorage.setItem('desupelec.settings', JSON.stringify({ quality: q === 'high' ? 'high' : 'low' })); }, quality);
    await page.addInitScript(() => localStorage.setItem('umami.disabled', '1')); // a test is not a visitor
    await page.addInitScript((b) => { localStorage.setItem('desupelec.bots', b); }, bots); // nobody else in a match, unless asked for
    if (!newcomer) await page.addInitScript(() => localStorage.setItem('desupelec.guide', 'over'));
    await page.goto(`${server.url}/?debug=1${query && '&' + query}`);
    return phone;
  }

  async close() { await this.context.close(); }

  // Lets the page live until something is true of it, at most that many seconds: of its own time, however slow the computer
  // is, and of the real one, for what is loading.
  async until(test, { seconds = 60, ms = 1000 / 64, arg } = {}) {
    for (let t = 0, end = Date.now() + seconds * 1000; t < seconds * 1000 || Date.now() < end; t += ms) {
      if (await this.page.evaluate(test, arg)) return;
      if (this.server.seed === null) await sleep(ms); else await this.frames(1, ms);
    }
    throw new Error('waited in vain for ' + test);
  }

  // That many frames, drawn or not: what is not drawn costs almost nothing. small: nobody will look at them.
  frames(n, ms = 1000 / 64, { drawn = false, small = false } = {}) {
    return this.page.evaluate(async ([n, ms, drawn, small]) => {
      const { composer: c, worldRenderer: w, renderer } = window.__S ?? {}, check = window.__check;
      if (c && !c.real) { c.real = c.render; c.render = (dt) => { if (check.drawn) { c.real(dt); check.seen?.(); } }; }
      // in high quality, what surfaces reflect: the whole campus, six times per frame
      if (w && !w.probes.real) { w.probes.real = w.probes.capture; w.probes.capture = (...a) => check.drawn && w.probes.real(...a); }
      check.drawn = drawn;
      const before = small && check.size(renderer.getPixelRatio() / 4, 0);
      for (let i = 0; i < n; i++) await check.frame(ms);
      if (small) check.size(...before);
    }, [n, ms, drawn, small]);
  }
  seconds(s) { return this.frames(Math.round(s * 64)); }
  // The same, but what the page asks for on the way has the time to come: by hand, seconds go by faster than files do.
  async unhurried(s) {
    for (let i = 0; i < s * 4; i++) {
      await this.seconds(0.25);
      for (let t = 0; t < 500 && this.coming.size; t++) await sleep(10);
    }
  }

  // Until that many seconds after the arrival on the campus, however long it took to load: its people are always in the
  // same place then.
  async moment(seconds) {
    const left = seconds * 64 - await this.page.evaluate(() => window.__check.ticks);
    if (left < 0) throw new Error(`${seconds} s after the arrival have already gone by`);
    await this.frames(left);
  }

  // From the lobby to the campus.
  async enter(name = 'Robot') {
    await this.until(() => !document.getElementById('campusBtn').disabled);
    await this.page.fill('#nameInput', name);
    await this.page.evaluate(() => document.activeElement.blur());
    await this.tap('#campusBtn');
    await this.until(() => window.__S?.stroll && window.__S.mapReady && window.__S.pred, { seconds: 120, ms: 4 });
  }

  // Everything is loaded and in its place: photos, bodies, sun, furniture. sun.on: in the versions of before, to compare with.
  async settle() {
    await this.page.waitForLoadState('networkidle');
    await this.until(() => { const w = window.__S.worldRenderer; return (w.sun.last ?? w.sun.on) && ![...w.furniture.values()].some((f) => f.work); }, { seconds: 120 });
    if (this.server.seed === null) await sleep(300); else await this.frames(8);
  }

  // ---- fingers
  touch(type, fingers = [...this.fingers]) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: fingers.map(([id, [x, y]]) => ({ id, x, y })) });
  }
  down(id, x, y) { this.fingers.set(id, [x, y]); return this.touch('touchStart'); }
  move(id, x, y) { this.fingers.set(id, [x, y]); return this.touch('touchMove'); }
  // Chrome lifts the fingers it is given: the one that leaves, not those that stay
  up(id) { const at = this.fingers.get(id); this.fingers.delete(id); return this.touch('touchEnd', this.fingers.size ? [[id, at]] : []); }
  // Pushes the stick of the left thumb: right and forward, from -1 to 1. Nothing: lets go of it.
  async stick(right = 0, forward = 0) {
    const x = this.width * 0.2, y = this.height * 0.65;
    if (!right && !forward) return this.fingers.has(1) && this.up(1);
    const at = [x + right * 50, y - forward * 50], now = this.fingers.get(1);
    if (now && Math.hypot(at[0] - now[0], at[1] - now[1]) < 12) return; // Chrome takes a move per frame of the screen: 16 ms each
    if (!now) await this.down(1, x, y);
    await this.move(1, ...at);
  }
  async middle(selector) {
    const box = await this.page.locator(selector).first().boundingBox();
    if (!box) throw new Error('nothing to touch: ' + selector);
    return [box.x + box.width / 2, box.y + box.height / 2];
  }
  async tap(selector) {
    const [x, y] = await this.middle(selector);
    await this.down(9, x, y);
    if (this.server.seed !== null) await this.frames(4);
    await this.up(9);
    if (this.server.seed !== null) await this.frames(2);
  }
  visible(selector) { return this.page.locator(selector).first().isVisible(); }

  // ---- what the server knows, and what it lets a test do
  ask(message = {}) { return this.page.evaluate((m) => window.__check.ask('/ws', m), message); }
  // Feet there, looking that way.
  async stand([x, y, z], yaw = null, pitch = 0) {
    await this.ask({ to: [x, y, z] });
    if (yaw !== null) await this.page.evaluate(([yaw, pitch]) => { Object.assign(window.__S, { yaw, pitch }); }, [(yaw + 360) % 360, pitch]);
    await this.frames(4);
  }
  // Walks with the stick through [x, y] points. Says where it got stuck.
  async walk(points, { seconds = 20 } = {}) {
    for (const to of points) {
      const from = await this.at(); let last = from, still = 0;
      for (let t = 0; ; t++) {
        const at = await this.at(), left = Math.hypot(to[0] - at[0], to[1] - at[1]);
        if (left < 30) break;
        still = Math.hypot(at[0] - last[0], at[1] - last[1]) < 1 ? still + 1 : 0;
        last = at;
        if (still > 8 || t * 8 > seconds * 64) { await this.stick(); throw new Error(`stuck at ${at.map(Math.round)} from ${from.map(Math.round)} to ${to}`); }
        await this.page.evaluate((yaw) => { window.__S.yaw = yaw; }, (Math.atan2(to[1] - at[1], to[0] - at[0]) * 180 / Math.PI + 360) % 360);
        await this.stick(0, 1);
        await this.frames(left < 120 ? 4 : 8);
      }
    }
    await this.stick();
    await this.frames(8);
  }
  at() { return this.page.evaluate(() => [...window.__S.pred.origin]); }

  // Draws until what the walls hide is known, and does not change any more: each object is tested once in 12 frames.
  // Returns the most that a frame then asks of the graphics card. Small pictures, a rough one first: nobody looks at them.
  hide() {
    return this.page.evaluate(async () => {
      const { __check: c, __S: { renderer, worldRenderer: w } } = window, [ratio, samples] = c.size(renderer.getPixelRatio() / 4, 0);
      c.drawn = true;
      for (let i = 0; i < 12 || !w.complete; i++) await c.frame(0.001); // time stands still
      c.size(ratio / 4, samples);
      let most, hidden;
      for (let i = 0, same = 0; same < 12; i++) {
        if (i === 100) throw new Error('what the walls hide never stops changing');
        c.count();
        await c.frame(0.001);
        const { draws, triangles, passes } = c.count(), before = hidden;
        hidden = w.occlusion.items.map((o) => Number(o.hidden)).join('');
        same = hidden === before ? same + 1 : 0;
        most = same ? { draws: Math.max(draws, most.draws), triangles: Math.max(triangles, most.triangles), passes: Math.max(passes, most.passes) } : { draws: 0, triangles: 0, passes: 0 };
      }
      c.size(ratio, samples);
      return most;
    });
  }

  // What a frame asks of the graphics card just after the player has turned to yaw, seen from behind as one plays: nobody knows yet
  // what the walls hide.
  turn(yaw) {
    return this.page.evaluate(async (yaw) => {
      const { __check: c, __S: S } = window;
      Object.assign(S, { yaw, pitch: 0 });
      c.drawn = false;
      for (let i = 0; i < 24; i++) await c.frame(16); // the camera comes behind
      c.drawn = true;
      for (let i = 0; i < 2; i++) await c.frame(0.001);
      c.count();
      await c.frame(0.001);
      const { draws, triangles } = c.count();
      return { draws, triangles };
    }, yaw);
  }

  // What a frame shows, roughly: how much of it is black, and how much is of one same colour.
  look() {
    return this.page.evaluate(async () => {
      const { __check: c, __S: S } = window, small = c.small ??= Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), to = small.getContext('2d', { willReadFrequently: true });
      c.seen = () => to.drawImage(S.renderer.domElement, 0, 0, 64, 36); // before the browser takes the picture away
      c.drawn = true;
      await c.frame(1000 / 64);
      c.seen = null; c.drawn = false;
      const { data } = to.getImageData(0, 0, 64, 36), colours = new Map();
      let black = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = data.subarray(i, i + 3), k = (r >> 3) << 10 | (g >> 3) << 5 | b >> 3;
        if (r + g + b < 24) black++;
        colours.set(k, (colours.get(k) ?? 0) + 1);
      }
      return { black: black / 2304, same: Math.max(...colours.values()) / 2304 };
    });
  }

  // The browser gives up on a picture that takes too long: what is still to be drawn comes first.
  async shot(file) {
    await this.page.evaluate(() => window.__check.finish());
    await this.page.screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  }
}
