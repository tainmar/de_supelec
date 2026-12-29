// /?bench: the same walk through the campus on every phone, then how smoothly it was drawn. Only the numbers of real
// phones say whether the game is smooth. /?bench=low (or medium, high) measures one level of quality. Nothing is sent.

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

const verdict = ({ average, slowest }) => (average >= 55 && slowest >= 30 ? 'Fluide.' : average >= 30 ? 'Jouable, mais pas encore fluide.' : 'Trop lent.');

export class Bench {
  // renderer, quality: those of the page. ready(): everything is loaded and on show. enter(): goes to the campus.
  constructor({ renderer, quality, ready, enter }) {
    Object.assign(this, { renderer, quality, ready, walk: new Walk(), times: [], since: 0, arrived: 0, start: 0, last: 0, result: null });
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
    this.times.length = 0;
    // a screen that nobody touches goes dark
    if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => { /* low battery */ });
  }

  // One picture is about to be drawn: where from.
  frame(now) {
    this.arrived ||= now;
    if (!this.start) {
      const wide = innerWidth > innerHeight;
      if (!wide || !this.ready() && now - this.arrived < LATEST) this.since = 0;
      else this.since ||= now;
      if (this.since && now - this.since > CALM) {
        this.loaded ??= this.since;
        this.start = this.last = now;
      }
      return this.walk.pose(0);
    }
    const seconds = (now - this.start) / 1000;
    if (!this.result) {
      if (now > this.last) this.times.push(now - this.last);
      this.last = now;
      const left = Math.ceil(this.walk.seconds - seconds);
      if (left !== this.left) this.note.textContent = `Mesure de la fluidité : encore ${this.left = Math.max(0, left)} s, ne touche à rien`;
      if (seconds >= this.walk.seconds) this.end();
    }
    return this.walk.pose(seconds);
  }

  async end() {
    const { renderer, quality } = this, gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    this.result = {
      ...summary(this.times), quality: quality.level, chosen: quality.chosen,
      width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
      screen: [screen.width, screen.height, devicePixelRatio], graphics: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      arrived: Math.round(this.arrived), loaded: Math.round(this.loaded),
    };
    const r = this.result;
    r.phone = await phoneName();
    const number = (v) => String(v).replace('.', ',');
    const level = { low: 'basse', medium: 'moyenne', high: 'haute' }[r.quality];
    this.text = [
      `${number(r.average)} images/s en moyenne, ${number(r.slowest)} pour le 1 % le plus lent (la pire : ${r.worst} ms)`,
      r.phone,
      `${r.graphics}, écran ${r.screen[0]} × ${r.screen[1]} (×${number(Math.round(r.screen[2] * 100) / 100)})`,
      `Qualité ${level}${r.chosen === 'auto' ? ' (automatique)' : ''}, image ${r.width} × ${r.height}`,
      `Campus en ${number(Math.round(r.arrived / 100) / 10)} s, complet en ${number(Math.round(r.loaded / 100) / 10)} s`,
    ].join('\n');
    document.getElementById('benchFps').textContent = `${Math.round(r.average)} images par seconde. ${verdict(r)}`;
    document.getElementById('benchText').textContent = this.text;
    document.getElementById('bench').dataset.result = JSON.stringify(r); // for the tools
    document.getElementById('bench').classList.remove('hidden');
    this.note.remove();
  }
}
