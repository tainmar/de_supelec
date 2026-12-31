// /?bench: the same walk through the campus on every phone, then how smoothly it was drawn. Only the numbers of real
// phones say whether the game is smooth. /?bench=low (or medium, high) measures one level of quality. /?bench=details
// stands still in a few places and leaves out, one by one, the parts of that quality: what each of them costs there. On a phone it
// begins and ends in the main hall: slower at the end, the phone is hot, and the place has nothing to do with it.
// Nothing is sent.
import { PARTS, PHONE_PARTS } from './quality.js';

// From the square in front of the south entrance to the one behind the north entrance, on the ways of
// maps/campus.paths.json: outside, cafeteria, clubs, blue hall, gym, main hall. x, y, floor.
export const ROUTE = [
  [96, -2480, 201], [75, -2140, 201], [69, -2052, 237], [48, -1712, 237], [128, -1536, 237], [144, -1344, 237],
  [480, -1232, 237], [512, -1072, 237], [528, -480, 237], [80, -464, 237], [-688, -320, 237], [-992, -352, 237],
  [-1072, 112, 237], [-1008, 624, 237], [-848, 736, 237], [-704, 848, 237], [-80, 832, 237], [784, 864, 237],
  [1008, 960, 237], [1088, 2256, 237], [1056, 2944, 237], [1184, 3856, 237], [1184, 4224, 237], [960, 4256, 237],
  [965, 4469, 237], [968, 4572, 188], [972, 4754, 188], [976, 4928, 111],
];
export const SPEED = 250; // a run
const EYES = 64, AHEAD = 160; // looks at where it will be, so that it turns before the corner
const CALM = 2000; // milliseconds before the measure, once everything is there
const LATEST = 60_000; // to load all the pictures. Then it starts anyway

export class Walk {
  constructor(route = ROUTE) {
    this.route = route;
    this.at = [0]; // distance of each point from the start
    for (let i = 1; i < route.length; i++) this.at.push(this.at[i - 1] + Math.hypot(...route[i].map((v, k) => v - route[i - 1][k])));
    this.length = this.at.at(-1);
    this.seconds = this.length / SPEED;
  }
  point(distance) {
    const d = Math.min(Math.max(distance, 0), this.length);
    const i = Math.max(1, this.at.findIndex((a) => a >= d));
    const [a, b] = [this.route[i - 1], this.route[i]], k = (d - this.at[i - 1]) / (this.at[i] - this.at[i - 1]);
    return a.map((v, n) => v + (b[n] - v) * k);
  }
  // Where the eyes are after some seconds, and the angle they look at.
  pose(seconds) {
    const d = Math.min(seconds * SPEED, this.length - 1);
    const p = this.point(d), to = this.point(d + AHEAD);
    return { eye: [p[0], p[1], p[2] + EYES], pitch: 0, yaw: Math.atan2(to[1] - p[1], to[0] - p[0]) * 180 / Math.PI };
  }
}

// Each step: a place, and what is left out there. sharp: pixels drawn per point of the screen, at most.
const FORECOURT = ['Parvis', { eye: [96, -2480, 265], pitch: 0, yaw: 90 }], CAFETERIA = ['Cafétéria', { eye: [480, -1232, 301], pitch: 0, yaw: 150 }];
const HALL = { eye: [1141, 3546, 301], pitch: 0, yaw: 82 };
const NAMES = { surfaces: 'surfaces', floors: 'reflets au sol', models: 'objets et arbres', grass: 'herbe', sky: 'nuages', air: 'ombres et brume', glow: 'halo',
  shine: 'reflets', wear: 'grain et usure', sun: 'soleil', corners: 'coins sombres', trees: 'arbres', smooth: 'bords lissés' };
const triesOf = (parts, sizes) => [['tout', []], ...parts.map((part) => [`sans ${NAMES[part]}`, [part]]), ...sizes.map((s) => [`image à ${String(s).replace('.', ',')}`, [], s]), ['rien de tout ça', parts]];
const PHONE = triesOf(PHONE_PARTS, [1]), only = (...parts) => triesOf(parts, []).slice(0, 1 + parts.length);
const STOPS = {
  high: [FORECOURT, CAFETERIA].map((spot) => [...spot, triesOf(PARTS, [1.5, 1])]),
  medium: [['Grand hall', HALL, PHONE], [...CAFETERIA, PHONE], [...FORECOURT, only('trees')], ['Grand hall à la fin', HALL, only()]],
};
const SETTLE = 900, MEASURE = 1700; // milliseconds
// Screens show a picture every 16.7 ms: one that takes 18 stays for 33, like one that takes 30. Drawn that many times in
// a row, the difference shows.
export const TIMES = 4;

export class Details {
  // apply(without, sharp): draws the next pictures that way. ready(): it is so
  constructor(apply, ready, level = 'high') {
    Object.assign(this, { apply, ready, step: -1, times: [], lines: STOPS[level].map(([name]) => [name]) });
    this.steps = STOPS[level].flatMap(([, pose, tries], spot) => tries.map(([name, without, sharp]) => ({ spot, pose, name, without, sharp })));
    this.seconds = this.steps.length * (SETTLE + MEASURE) / 1000;
  }
  get left() { return Math.ceil((this.steps.length - Math.max(0, this.step)) * (SETTLE + MEASURE) / 1000); }
  // How many times to draw the next picture.
  get repeat() { return this.step < 0 || this.over ? 1 : TIMES; }
  get over() { return this.step >= this.steps.length; }
  pose() { return this.steps[Math.min(Math.max(0, this.step), this.steps.length - 1)].pose; }
  next(now) {
    const s = this.steps[++this.step];
    this.from = now;
    this.times.length = 0;
    if (s) this.apply(new Set(s.without), s.sharp ?? Infinity); else this.apply(new Set(), Infinity);
  }
  // A picture was shown for that long.
  shown(time, now) {
    if (this.step < 0) return this.next(now);
    if (now - this.from < SETTLE) { if (!this.ready()) this.from = now; return; }
    this.times.push(time / this.repeat);
    if (now - this.from < SETTLE + MEASURE) return;
    const { spot, name } = this.steps[this.step];
    this.lines[spot].push(`${name} ${String(usual(this.times)).replace('.', ',')}`);
    this.next(now);
  }
  get text() { return this.lines.map(([place, ...all]) => `${place}, en ms par image : ${all.join(' ; ')}`).join('\n'); }
}

// The average without the slowest tenth: a shader prepared late says nothing of the others.
export function usual(times) {
  const kept = [...times].sort((a, b) => a - b).slice(0, Math.max(1, Math.floor(times.length * 0.9)));
  return Math.round(kept.reduce((a, b) => a + b, 0) / kept.length * 10) / 10;
}

// times: how long each picture stayed on the screen, in milliseconds.
export function summary(times) {
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const slowest = [...times].sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(times.length / 100)));
  const round = (v) => Math.round(v * 10) / 10;
  return {
    average: round(1000 * times.length / sum(times)),
    slowest: round(1000 * slowest.length / sum(slowest)), // the slowest hundredth of the pictures
    worst: Math.round(slowest[0]), // the longest one, in milliseconds
    pictures: times.length,
  };
}

// The three slowest passages of the walk, of three seconds each: when they start, and how long a picture stays there.
export function passages(times, long = 3000) {
  const all = [];
  let from = 0, sum = 0, n = 0;
  for (const t of times) {
    sum += t; n++;
    if (sum < long) continue;
    all.push([Math.round(from / 1000), Math.round(sum / n * 10) / 10]);
    from += sum; sum = n = 0;
  }
  return all.sort((a, b) => b[1] - a[1]).slice(0, 3);
}

// The whole walk, three seconds at a time: how long a picture stays, how much of that is spent by the page itself, and the part
// of the full size it has. A picture that stays much longer than the page works waits for the graphics card.
export function course(times, work, parts, long = 3000) {
  const all = [], mean = (list, from, to) => list.slice(from, to).reduce((a, b) => a + b, 0) / (to - from);
  for (let i = 0, from = 0, sum = 0; i < times.length; i++) {
    sum += times[i];
    if (sum < long && i < times.length - 1) continue;
    all.push([mean(times, from, i + 1), mean(work, from, i + 1), 100 * mean(parts, from, i + 1)].map(Math.round));
    from = i + 1; sum = 0;
  }
  return all;
}

// The longest pictures of the walk, for whoever looks for a freeze: when, how much of it the page itself worked, on what, and what the
// graphics card had never seen before.
export const longest = (pictures) => pictures.toSorted((a, b) => b.time - a.time).slice(0, 3).map(({ time, second, work, steps, fresh }) => {
  const parts = steps.filter(([, ms]) => ms >= 1).map(([name, ms]) => `${name} ${Math.round(ms)}`), more = Object.entries(fresh).filter(([, n]) => n > 0).map(([name, n]) => `+${n} ${name}`);
  return `${Math.round(time)} ms à ${String(Math.round(second * 10) / 10).replace('.', ',')} s, calcul ${Math.round(work)}${parts.length ? ` (${parts.join(', ')})` : ''}${more.length ? `, ${more.join(', ')}` : ''}`;
});

// iPhones do not say which one they are: the size of the screen narrows it down.
export async function phoneName(nav = navigator) {
  const ua = nav.userAgent;
  const told = await nav.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).catch(() => null);
  if (told?.model) return `${told.model}, ${told.platform} ${told.platformVersion.split('.')[0]}`;
  const ios = ua.match(/(iPhone|iPad).*? OS (\d+)_(\d+)/), safari = ua.match(/Version\/([\d.]+)/);
  if (ios) return `${ios[1]}, iOS ${ios[2]}.${ios[3]}${safari ? `, Safari ${safari[1]}` : ''}`;
  const android = ua.match(/Android [\d.]+; ([^;)]+)/);
  return android ? android[1] : told?.platform || nav.platform || 'Appareil inconnu';
}

// Safari, since iOS 27, runs the JavaScript of plain http pages up to ten times slower and more: https://bugs.webkit.org/show_bug.cgi?id=324968
export const slowedDown = (page = globalThis) => (page.isSecureContext === false ? ['Mesure faussée : cette adresse n’est pas en https, un iPhone y ralentit le jeu.'] : []);

const verdict = ({ average, slowest }) => (average >= 55 && slowest >= 30 ? 'Fluide.' : average >= 30 ? 'Jouable, mais pas encore fluide.' : 'Trop lent.');

export class Bench {
  // renderer, quality: those of the page. ready(): everything is loaded and on show. enter(): goes to the campus.
  // details(without, sharp): draws the next pictures without these parts, to measure each of them; otherwise, the walk.
  // sharpness: which part of the full size the pictures have, see quality.js
  constructor({ renderer, quality, sharpness = null, ready, enter, details = null }) {
    Object.assign(this, { renderer, quality, sharpness, parts: [], work: [], working: 0, long: [], steps: [], did: [], fresh: {}, ready, walk: new Walk(), makeDetails: () => (details ? new Details(details, ready, quality.level === 'high' ? 'high' : 'medium') : null), times: [], since: 0, arrived: 0, start: 0, last: 0, result: null });
    const address = location.href; // the campus changes it on arrival
    document.documentElement.classList.add('bench');
    document.body.insertAdjacentHTML('beforeend', `
      <div id="benchNote" role="status">Mesure de la fluidité : chargement du campus…</div>
      <div id="bench" class="screen hidden"><div class="panel">
        <h2>Fluidité sur ton téléphone</h2>
        <p id="benchFps"></p>
        <pre id="benchText"></pre>
        <div class="row"><button id="benchCopy" class="primary">Copier</button><button id="benchAgain">Refaire</button></div>
        <a href="/">Entrer sur le campus</a>
      </div></div>`);
    this.note = document.getElementById('benchNote');
    document.getElementById('benchAgain').addEventListener('click', () => { location.href = address; });
    document.getElementById('benchCopy').addEventListener('click', (e) => navigator.clipboard.writeText(this.text)
      .then(() => { e.target.textContent = 'Copié'; }, () => { e.target.textContent = 'Copie impossible : fais une capture'; }));
    document.addEventListener('visibilitychange', () => { if (!this.result) this.again(); });
    this.again();
    enter();
  }
  // The browser draws nothing while the page is hidden: what was measured is lost.
  again() {
    this.start = this.since = 0;
    this.times.length = this.parts.length = this.work.length = this.long.length = 0;
    this.details = this.makeDetails();
    // a screen that nobody touches goes dark
    if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => { /* low battery */ });
  }

  // One picture is about to be drawn: where from.
  frame(now) {
    this.arrived ||= now;
    if (this.start && !this.result && innerWidth < innerHeight) this.again(); // the page asks to turn the phone back
    if (!this.start) {
      const there = this.ready() || now - this.arrived > LATEST;
      if (there) this.loaded ??= now;
      if (!there || innerWidth < innerHeight) this.since = 0;
      else this.since ||= now;
      if (this.since && now - this.since > CALM) { this.start = this.last = now; this.sharpness?.again(); }
      return this.details?.pose() ?? this.walk.pose(0);
    }
    if (this.details) return this.stand(now);
    const seconds = (now - this.start) / 1000;
    if (!this.result) {
      if (now > this.last) {
        const time = now - this.last;
        this.times.push(time); this.parts.push(this.sharpness?.part ?? 1); this.work.push(this.working);
        if (time > 25) this.long.push({ time, second: (this.last - this.start) / 1000, work: this.working, steps: this.did, fresh: this.fresh });
      }
      this.last = now;
      this.say(this.walk.seconds - seconds);
      if (seconds >= this.walk.seconds) this.end();
    }
    return this.walk.pose(seconds);
  }
  // The page has just done that part of a picture. since: when it began, for the first one.
  step(name, since = this.at) { this.at = performance.now(); this.steps.push([name, this.at - since]); }
  // How long the page itself worked on the picture just asked for, in milliseconds.
  worked(ms) {
    const { memory, programs } = this.renderer.info, sent = { textures: memory.textures, modèles: memory.geometries, programmes: programs?.length ?? 0 };
    this.fresh = Object.fromEntries(Object.entries(sent).map(([k, n]) => [k, n - (this.sent?.[k] ?? n)]));
    Object.assign(this, { working: ms, did: this.steps, steps: [], sent });
  }
  stand(now) {
    if (!this.result) {
      if (now > this.last) this.details.shown(now - this.last, now);
      this.last = now;
      this.say(this.details.left);
      if (this.details.over) this.end();
    }
    return this.details.pose();
  }
  say(seconds) {
    const left = Math.max(0, Math.ceil(seconds));
    if (left !== this.left) this.note.textContent = `Mesure de la fluidité : encore ${this.left = left} s, ne touche à rien`;
  }

  async end() {
    const { renderer, quality } = this, gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    this.result = {
      ...(this.details ? { details: this.details.lines } : summary(this.times)), quality: quality.level, chosen: quality.chosen,
      width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
      screen: [screen.width, screen.height, devicePixelRatio], graphics: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      arrived: Math.round(this.arrived), loaded: Math.round(this.loaded),
      stages: performance.getEntriesByType('mark').map((m) => [m.name, Math.round(m.startTime)]), // see loadMap in main.js
    };
    const r = this.result;
    r.phone = await phoneName();
    const number = (v) => String(v).replace('.', ',');
    const level = { low: 'basse', medium: 'moyenne', high: 'haute' }[r.quality];
    this.text = [
      ...slowedDown(),
      this.details?.text ?? `${number(r.average)} images/s en moyenne, ${number(r.slowest)} pour le 1 % le plus lent (la pire : ${r.worst} ms)`,
      ...(this.details ? [] : [`Passages les plus lents : ${passages(this.times).map(([s, ms]) => `${number(ms)} ms à ${s} s`).join(', ')}`]),
      ...(this.details ? [] : [`Toutes les 3 s, ms par image / dont calcul / netteté : ${course(this.times, this.work, this.parts).map((c) => c.join('/')).join(' ')}`]),
      ...(this.long.length ? [`Images les plus longues : ${longest(this.long).join(' ; ')}`] : []),
      r.phone,
      `${r.graphics}, écran ${r.screen[0]} × ${r.screen[1]} (×${number(Math.round(r.screen[2] * 100) / 100)})`,
      ...(this.details || !this.parts.length ? [] : [`Netteté : ${Math.round(100 * this.parts.reduce((a, b) => a + b) / this.parts.length)} % en moyenne, ${Math.round(100 * Math.min(...this.parts))} % au plus bas`]),
      `Qualité ${level}${r.chosen === 'auto' ? ' (automatique)' : ''}, image ${r.width} × ${r.height}`,
      `Campus en ${number(Math.round(r.arrived / 100) / 10)} s, complet en ${number(Math.round(r.loaded / 100) / 10)} s`,
      ...(r.stages.length ? [r.stages.map(([name, ms]) => `${name} ${number(Math.round(ms / 100) / 10)} s`).join(', ')] : []),
    ].join('\n');
    document.getElementById('benchFps').textContent = this.details ? 'Ce que coûte chaque effet' : `${Math.round(r.average)} images par seconde. ${verdict(r)}`;
    document.getElementById('benchText').textContent = this.text;
    document.getElementById('bench').dataset.result = JSON.stringify(r); // for the tools
    document.getElementById('bench').classList.remove('hidden');
    this.note.remove();
  }
}
