// Runs in the page before anything of the game. seed: null leaves the clock and chance alone (to measure real time).
// By hand, the page lives in its own time: __check.frame(ms) lets that much of it pass, then draws one frame, and the
// server (started with --test) follows. The same inputs give the same game, however slow the computer is.
export function inject({ seed }) {
  const check = window.__check = { sockets: [], gl: {}, frames: 0 };
  const later = window.setTimeout.bind(window);
  check.wait = (ms) => new Promise((ok) => later(ok, ms)); // real time
  // Until everything asked of the graphics card is drawn, and what the picture says of the objects hidden by walls
  // (occlusion.js) can be read. A graphics card answers before the next frame. The processor does many frames later: the
  // page would go on drawing what is hidden, and pictures would pile up until the browser gives up waiting for the last.
  check.finish = async () => {
    const S = window.__S, gl = S?.renderer.getContext(), done = gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    // in real time the page goes on drawing, and asking: without a graphics card, there is always one that waits
    const late = ({ waiting, query }) => seed !== null && waiting && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE);
    gl?.flush();
    for (let i = 0; gl && (gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED || S.worldRenderer?.occlusion.items.some(late)); i++) {
      if (i === 60000) throw new Error('the picture is never finished');
      await check.wait(1);
    }
    gl?.deleteSync(done);
  };
  // Pixels drawn per point of the screen, and samples that smooth each pixel, which cost the processor more than all the
  // rest. Returns those of before.
  check.size = (ratio, samples) => {
    const { renderer, composer } = window.__S, targets = [composer.renderTarget1, composer.renderTarget2], before = [renderer.getPixelRatio(), targets[0].samples];
    for (const t of targets) { t.samples = samples; t.dispose(); }
    renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio);
    return before;
  };

  // ---- what is asked of the graphics card, counted from outside the game
  const P = WebGL2RenderingContext.prototype, count = { draws: 0, triangles: 0, passes: 0, textures: 0, buffers: 0, programs: 0 };
  const wrap = (name, f) => { const real = P[name]; P[name] = function (...a) { f.call(this, a); return real.apply(this, a); }; };
  const triangles = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? n - 2 : 0);
  const draw = (mode, n, times = 1) => { count.draws++; count.triangles += triangles(mode, n) * times; };
  wrap('drawElements', (a) => draw(a[0], a[1]));
  wrap('drawArrays', (a) => draw(a[0], a[2]));
  wrap('drawElementsInstanced', (a) => draw(a[0], a[1], a[4]));
  wrap('drawArraysInstanced', (a) => draw(a[0], a[2], a[3]));
  wrap('bindFramebuffer', () => count.passes++);
  wrap('linkProgram', () => count.programs++);
  const BYTES = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x8051: 3, 0x8229: 1, 0x822B: 2, 0x81A6: 4, 0x88F0: 4, 0x8CAC: 4, 0x8C3A: 4, 0x822D: 2, 0x822F: 4, 0x81A5: 2, 0x822E: 4 };
  // by format of blocks of 4x4 pixels: ETC2, BC1, BC3, BC7. Those of ASTC, always 16 bytes, have 14 sizes, in this order
  const BLOCK = { 0x9274: 8, 0x9275: 8, 0x9278: 16, 0x9279: 16, 0x83F0: 8, 0x83F1: 8, 0x8C4C: 8, 0x83F3: 16, 0x8C4F: 16, 0x8E8C: 16, 0x8E8D: 16 };
  const ASTC = [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]];
  const astc = (format) => (format >= 0x93B0 && format <= 0x93BD ? ASTC[format - 0x93B0] : format >= 0x93D0 && format <= 0x93DD ? ASTC[format - 0x93D0] : null);
  const size = (format, w, h) => {
    const [x, y] = astc(format) ?? [4, 4], bytes = astc(format) ? 16 : BLOCK[format];
    return bytes ? Math.ceil(w / x) * Math.ceil(h / y) * bytes : w * h * (BYTES[format] ?? 4);
  };
  const bound = new Map(), sizes = new Map(), unit = { now: 0 };
  wrap('activeTexture', ([u]) => { unit.now = u; });
  wrap('bindTexture', ([t, x]) => bound.set(unit.now + ':' + t, x));
  const put = (target, bytes) => {
    const x = bound.get(unit.now + ':' + (target >= 0x8515 && target <= 0x851A ? 0x8513 : target));
    if (x) { sizes.set(x, (sizes.get(x) || 0) + bytes); count.textures += bytes; }
  };
  const levels = (n, format, w, h, deep) => { let b = 0; for (let i = 0; i < n; i++) b += size(format, Math.max(1, w >> i), Math.max(1, h >> i)) * deep; return b; };
  wrap('texStorage2D', ([t, n, f, w, h]) => put(t, levels(n, f, w, h, t === 0x8513 ? 6 : 1)));
  wrap('texStorage3D', ([t, n, f, w, h, d]) => put(t, levels(n, f, w, h, d)));
  // A canvas sent with nothing on it: a wall that stays black. And one that is emptied once sent, without being drawn on what
  // memory.js calls paper: the browser could have emptied it before.
  const small = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d', { willReadFrequently: true });
  const sent = new WeakMap(), where = () => new Error().stack.split('\n').slice(4, 10).join(' ').replace(/https?:\/\/[^/]*/g, '');
  const full = (a) => {
    const from = a.at(-1);
    if (!(from instanceof HTMLCanvasElement)) return;
    if (from.width && from.height) sent.set(from, `${from.width} x ${from.height}`);
    small.clearRect(0, 0, 16, 16);
    if (from.width && from.height) small.drawImage(from, 0, 0, 16, 16);
    if (!small.getImageData(0, 0, 16, 16).data.some(Boolean)) console.error(`an empty picture was sent, ${from.width} x ${from.height}: ${where()}`);
  };
  wrap('texImage2D', (a) => { full(a); if (a.length >= 9 && a[3] && a[4]) put(a[0], size(a[2], a[3], a[4])); });
  wrap('texSubImage2D', full);
  const wide = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
  Object.defineProperty(HTMLCanvasElement.prototype, 'width', { ...wide, set(n) {
    if (!n && sent.has(this) && this.getContext('2d')?.getContextAttributes().willReadFrequently === false) console.error(`a picture that is sent once is not on paper, ${sent.get(this)}: ${where()}`);
    wide.set.call(this, n);
  } });
  wrap('compressedTexImage2D', (a) => put(a[0], size(a[2], a[3], a[4])));
  wrap('deleteTexture', ([x]) => { count.textures -= sizes.get(x) || 0; sizes.delete(x); });
  const buffers = new Map(), buffer = {};
  wrap('bindBuffer', ([t, x]) => { buffer[t] = x; });
  wrap('bufferData', ([t, d]) => { const n = typeof d === 'number' ? d : d?.byteLength || 0, x = buffer[t]; count.buffers += n - (buffers.get(x) || 0); buffers.set(x, n); });
  wrap('deleteBuffer', ([x]) => { count.buffers -= buffers.get(x) || 0; buffers.delete(x); });
  // what one frame asked for, and what is held in memory
  check.count = () => { const c = { ...count, triangles: Math.round(count.triangles) }; count.draws = count.triangles = count.passes = 0; return c; };

  // ---- the sockets, to know when the server has answered
  const Socket = window.WebSocket;
  window.WebSocket = class extends Socket {
    constructor(...a) {
      super(...a);
      this.asked = [];
      check.sockets.push(this);
      this.addEventListener('message', (e) => { // before the game, which has nothing to do with these
        if (typeof e.data !== 'string' || !e.data.includes('"t":"test"')) return;
        e.stopImmediatePropagation();
        this.asked.shift()?.(JSON.parse(e.data).state);
      });
      this.addEventListener('close', () => { this.asked.forEach((f) => f(null)); this.asked = []; });
    }
  };
  // Asks the server at this address for something of the tests: see Hub::test. null when there is no connection.
  check.ask = (path, message) => new Promise((ok) => {
    const ws = check.sockets.findLast((s) => s.readyState === 1 && new URL(s.url).pathname === path);
    if (!ws) return ok(null);
    ws.asked.push(ok);
    ws.send(JSON.stringify({ t: 'test', ...message }));
  });
  // ---- who listens in the page, and the timers that repeat, to know what a mini-game leaves behind. Not those that listen
  // once, nor on what is gone.
  const ears = new WeakMap(), E = EventTarget.prototype, { addEventListener: add, removeEventListener: remove } = E;
  const kind = (type, options) => type + (options === true || options?.capture ? ' capture' : '');
  E.addEventListener = function (type, heed, options) {
    if (heed && !options?.once) {
      const all = ears.get(this) ?? new Map(), k = kind(type, options);
      ears.set(this, all.set(k, (all.get(k) ?? new Set()).add(heed)));
    }
    return add.call(this, type, heed, options);
  };
  E.removeEventListener = function (type, heed, options) {
    ears.get(this)?.get(kind(type, options))?.delete(heed);
    return remove.call(this, type, heed, options);
  };
  check.listeners = () => [window, document, ...document.querySelectorAll('*')].reduce((n, t) => n + [...ears.get(t)?.values() ?? []].reduce((m, heeds) => m + heeds.size, 0), 0);
  check.timers = () => null;
  check.real = seed === null; // the time of the computer: nobody counts the ticks
  if (check.real) return;

  // ---- time and chance
  let now = 1000, ids = 0, served = null;
  const timers = new Map();
  check.timers = () => [...timers.values()].filter((t) => t.every).length; // those that repeat: the others end by themselves
  let frames = [];
  performance.now = () => now;
  const started = Date.UTC(2010, 4, 20, 10);
  Date.now = () => started + now;
  Object.defineProperty(Event.prototype, 'timeStamp', { get: () => now });
  window.setTimeout = (f, ms = 0, ...a) => { timers.set(++ids, { at: now + Math.max(0, ms), f, a }); return ids; };
  window.setInterval = (f, ms = 0, ...a) => { timers.set(++ids, { at: now + Math.max(1, ms), every: Math.max(1, ms), f, a }); return ids; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestAnimationFrame = (f) => { frames.push([++ids, f]); return ids; };
  window.cancelAnimationFrame = (id) => { frames = frames.filter((x) => x[0] !== id); };
  let state = seed;
  Math.random = () => { // as mulberry32 in shared/sim.js
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const guard = (f, ...a) => { try { f(...a); } catch (e) { console.error(String(e?.stack ?? e)); } };
  function pass(ms) {
    const end = now + ms;
    for (;;) {
      let next = null, id = 0;
      for (const [k, t] of timers) if (t.at <= end && (!next || t.at < next.at)) { next = t; id = k; }
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every) next.at += next.every; else timers.delete(id);
      guard(next.f, ...next.a);
    }
    now = end;
    const due = frames;
    frames = [];
    for (const [, f] of due) guard(f, now);
    check.frames++;
  }
  // setTimeout(0) would cost 4 ms each time
  const door = new MessageChannel(), waiting = [];
  door.port1.onmessage = () => waiting.shift()();
  const breathe = () => new Promise((ok) => { waiting.push(ok); door.port2.postMessage(0); });
  const ARRIVAL = 60000;
  // A frame: the page first, whose commands leave, then as much time on the server.
  check.frame = async (ms) => {
    pass(ms);
    if (check.drawn) await check.finish(); else await breathe();
    if (!window.__S?.connected || !window.__S.mapReady) { served = null; return; }
    if (!served) {
      // however long it took to load, one arrives a minute after the page was opened, and chance starts again
      now = Math.max(now, ARRIVAL - ms); // at once, as if the page had slept: it must not wonder why nothing arrives
      pass(ms);
      state = seed;
      served = { from: now - ms, campus: 0, games: 0 };
    }
    const elapsed = now - served.from, campus = Math.floor(elapsed * 0.064 + 1e-6) - served.campus, games = Math.floor(elapsed * 0.06 + 1e-6) - served.games;
    served.campus += campus; served.games += games;
    check.ticks = served.campus; // since the arrival
    const [, match, race] = await Promise.all([campus && check.ask('/ws', { ticks: campus, brief: true }), ...['/foot', '/relais'].map((game) => games && check.ask(game, { ticks: games }))]);
    check.match = match || (window.__S.foot?.playing ? check.match : null);
    check.race = race || check.race;
  };
}
