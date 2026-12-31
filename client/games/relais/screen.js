// What is written over the picture: the circle that closes, the glasses of both teams, and the panel of the end. The whole screen
// is the button, so nothing here takes a touch but the few buttons.
import { CHOKED, POOR, STRAY, beatOf, isDone, isLast } from './rules.js';

const WORDS = ['Parfait', 'Bien', ['Un peu tôt', 'Un peu tard'], ['Trop tôt', 'Trop tard'], 'Fausse route !'], INKS = ['#ffd56a', '#ffffff', '#c9ccd1', '#9aa0a8', '#ff8d7e'];
export const LEVELS = ['1A', '2A', '3A'];
// What the arrow asks, by way: to the neighbour, to one's own second glass, back to the neighbour, on the head
const PASS = { 1: 'PASSE', 2: 'LE DEUXIÈME', 3: 'PASSE', 4: 'SUR LA TÊTE' };
const TURNS = [0, 0, Math.PI / 2, Math.PI, -Math.PI / 2];
const OPEN = 2.4, POP = 0.75; // how wide the circle starts; seconds a verdict is shown
const AMBER = '#f0b93a';

const el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const seconds = (ticks, rate) => (ticks / rate).toFixed(1).replace('.', ',') + ' s';
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };

// What to say of a tap: on which side of the beat it fell, or one cannot do better. before: the team as it was.
export function wordFor(rules, before, { verdict, tick }) {
  const off = tick - (beatOf(rules, before, tick) ?? tick);
  if (verdict === STRAY && Math.abs(off) <= rules.windows[POOR]) return 'Petite gorgée'; // on the beat, but still coughing
  const word = WORDS[verdict];
  return typeof word === 'string' ? word : word[off < 0 ? 0 : 1];
}

// And of a whole race, when they are nearly always on the same side of it. offs: ticks from the beat, of each tap; idle: what to do,
// for whoever has never done it. '' otherwise.
export function advice(rules, offs, idle = '') {
  if (!offs.length) return idle;
  const missed = offs.filter((d) => Math.abs(d) > rules.windows[1]), late = missed.filter((d) => d > 0).length;
  if (missed.length < 6 || missed.length < offs.length / 3) return '';
  if (late > missed.length * 0.75) return 'Tu tapes trop tard : devance le cercle.';
  return late < missed.length * 0.25 ? 'Tu tapes trop tôt : attends le cercle.' : '';
}

export class Screen {
  // on: { leave, again, invite, level(n), skip }
  constructor(root, on, phone) {
    this.phone = phone;
    this.box = el('div', 'relais');
    this.ring = el('canvas');
    this.ink = this.ring.getContext('2d');
    this.strips = [this.strip('mine'), this.strip('theirs')];
    this.leave = el('button', 'leave', '✕'); this.leave.setAttribute('aria-label', 'Quitter');
    this.turn = el('div', 'turn'); this.word = el('div', 'word'); this.word.append(el('b'), el('span'));
    this.hint = el('div', 'hint', phone ? 'BOIS' : 'Espace : une gorgée · flèche : passer le verre');
    this.hint.classList.toggle('keys', !phone);
    this.lesson = el('div', 'lesson hidden'); this.skip = el('button', 'skip', 'Passer'); this.lesson.append(el('p'), this.skip);
    this.veil = el('div', 'veil', 'On sort les verres…');
    this.end = el('div', 'end hidden');
    this.title = el('h2'); this.facts = el('p'); this.more = el('p'); this.quest = el('p', 'quest', 'Mission accomplie : Trophée Ricard'); this.wait = el('p', 'wait');
    this.levels = el('div', 'levels'); this.levels.append(el('span', '', 'Adversaires :'), ...LEVELS.map((l, i) => { const b = el('button', '', l); b.addEventListener('click', () => on.level(i)); return b; }));
    this.invite = el('button', 'friends', 'Inviter');
    this.end.append(this.title, this.quest, this.facts, this.more, this.levels, this.invite, this.wait, this.small = el('small'));
    this.again = el('button', 'again primary hidden', 'Revanche');
    this.box.append(this.ring, ...this.strips.map((s) => s.box), this.leave, this.turn, this.word, this.hint, this.lesson, this.end, this.again, this.veil);
    for (const [b, f] of [[this.leave, on.leave], [this.again, on.again], [this.invite, on.invite], [this.skip, on.skip]]) b.addEventListener('click', f);
    root.append(this.box);
    this.popped = null;
    this.flash = 0;
  }

  strip(cls) {
    const box = el('div', 'strip ' + cls), name = el('span', 'name'), row = el('div', 'row'), pace = el('span', 'pace');
    const glasses = Array.from({ length: 6 }, () => { const g = el('i'); g.append(el('u')); return g; });
    row.append(...glasses, pace);
    box.append(name, row);
    return { box, name, glasses, pace };
  }

  names(mine, theirs) { write(this.strips[0].name, mine); write(this.strips[1].name, theirs); }

  // teams: ours first. show: whether there is a race to show
  score(rules, teams, show) {
    this.strips.forEach(({ box, glasses, pace }, n) => {
      const t = teams[n];
      box.classList.toggle('hidden', !show);
      glasses.forEach((g, i) => {
        const left = i < t.glass ? 0 : i > t.glass ? 1 : t.left / rules.glass, k = Math.round(left * 100) + '%';
        if (g.k !== k) { g.k = k; g.firstChild.style.height = k; }
        g.classList.toggle('now', i === t.glass); g.classList.toggle('empty', i < t.glass);
      });
      write(pace, '×' + (t.pace + 1));
      pace.classList.toggle('fast', t.pace > 0);
    });
  }

  // A word in the middle, for a moment.
  say(title, sub = '', ms = 900, kind = '') {
    const [a, b] = this.word.children;
    write(a, title); write(b, sub);
    this.word.className = 'word ' + kind;
    void this.word.offsetWidth; // starts the animation again
    this.word.classList.add('on');
    this.wordEnds = performance.now() + ms;
  }

  verdict(verdict, word, now) {
    this.popped = { verdict, word, at: now, free: [this.strips[0].box.getBoundingClientRect().right, this.strips[1].box.getBoundingClientRect().left] };
    if (verdict < CHOKED) this.flash = 1;
  }

  // The circle, at that point of the screen. team: who drinks; turn: whether it is ours to drink; tick: now
  circle(rules, team, at, tick, now, dt, turn) {
    if (now > (this.wordEnds ?? Infinity)) { this.word.classList.remove('on'); this.wordEnds = undefined; }
    const upright = innerHeight > innerWidth, R = this.radius = upright ? 52 : 44 * Math.min(1.6, Math.max(1, innerHeight / 430)), size = Math.ceil(R * 7.7), ratio = Math.min(2, devicePixelRatio || 1), c = this.ink;
    if (this.size !== size * ratio) { this.size = size * ratio; this.ring.width = this.ring.height = this.size; this.ring.style.width = this.ring.style.height = size + 'px'; }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, size, size);
    this.ring.classList.toggle('hidden', !at);
    if (!at) return;
    this.ring.style.transform = `translate(${(at.x - size / 2).toFixed(1)}px, ${(at.y - size / 2).toFixed(1)}px)`;
    c.translate(size / 2, size / 2);
    c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const done = isDone(rules, team), every = rules.paces[team.pace], before = team.beat - tick, wait = before > every && team.glass > 0; // the glass goes to the next one meanwhile
    this.flash *= Math.exp(-dt * 9);
    if (!done && !wait) {
      const last = isLast(rules, team), p = ((((tick - team.beat) % every) + every) % every) / every, onIt = Math.max(0, 1 - Math.min(p, 1 - p) * every / 5);
      const color = last ? AMBER : '#ffffff', faint = turn ? 1 : 0.45;
      const circle = (r, w, alpha, ink = color) => {
        c.beginPath(); c.arc(0, 0, r, 0, 7);
        c.globalAlpha = alpha * faint * 0.45; c.lineWidth = w + 3; c.strokeStyle = '#000'; c.stroke(); // legible on a white wall
        c.globalAlpha = alpha * faint; c.lineWidth = w; c.strokeStyle = ink; c.stroke();
      };
      if (this.flash > 0.03 || onIt) { c.globalAlpha = faint * Math.max(0.55 * this.flash, 0.22 * onIt); c.fillStyle = this.flash > 0.03 ? INKS[this.popped?.verdict ?? 1] : color; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); }
      circle(R, 4 + 3 * onIt, 0.95);
      circle(R * (OPEN - (OPEN - 1) * p), 3, Math.min(1, p * 3));
      if (before > 0 && !team.glass && !this.quiet) { // the count
        const n = Math.ceil(before / every);
        c.globalAlpha = 0.9; c.font = '800 40px system-ui, sans-serif'; c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.55)';
        if (n < rules.countIn) { c.strokeText(n, 0, 2); c.fillStyle = '#fff'; c.fillText(n, 0, 2); }
      }
      if (last && turn) this.arrow(c, R, rules.ways[team.glass], upright ? 72 : 64, now);
    }
    const age = this.popped ? (now - this.popped.at) / 1000 : POP;
    if (age < POP) {
      const { verdict, word, free: [left, right] } = this.popped, up = Math.min(1, age * 9);
      const under = !done && !wait && turn && isLast(rules, team) && rules.ways[team.glass] === 4; // the arrow is above
      const y = (R + (upright ? 34 : 30) + 10 * Math.min(1, age * 2.5)) * (under ? 1 : -1);
      c.globalAlpha = Math.min(1, (POP - age) * 5);
      c.font = `800 ${(upright ? 26 : 24) * (0.6 + 0.55 * up - 0.15 * Math.min(1, age * 4.5))}px system-ui, sans-serif`;
      const half = c.measureText(word).width / 2 + 10, x = upright || under ? 0 : Math.max(left + half, Math.min(right - half, at.x)) - at.x; // between the glasses of both teams
      c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.6)'; c.strokeText(word, x, y);
      c.fillStyle = INKS[verdict]; c.fillText(word, x, y);
    }
    c.globalAlpha = 1;
  }

  arrow(c, R, way, long, now) {
    const a = TURNS[way], k = 5 * Math.sin(now / 95), far = R + 14 + k;
    c.save();
    c.rotate(a);
    c.globalAlpha = 1;
    c.beginPath();
    c.moveTo(far, -9); c.lineTo(far + long * 0.5, -9); c.lineTo(far + long * 0.5, -24); c.lineTo(far + long, 0); c.lineTo(far + long * 0.5, 24); c.lineTo(far + long * 0.5, 9); c.lineTo(far, 9); c.closePath();
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.55)'; c.stroke(); c.fillStyle = AMBER; c.fill();
    c.restore();
    c.globalAlpha = 1;
    const x = Math.cos(a) * (R + 14 + long * 0.45), y = Math.sin(a) * (R + long * 0.5) + (way % 2 ? 40 : 0), side = way % 2 ? 0 : 1;
    c.textAlign = side ? 'left' : 'center';
    c.font = '800 18px system-ui, sans-serif'; c.lineWidth = 5; c.strokeStyle = 'rgba(0,0,0,.6)';
    c.strokeText(PASS[way], x + side * 32, y); c.fillStyle = AMBER; c.fillText(PASS[way], x + side * 32, y);
    c.textAlign = 'center';
  }

  teach(text) {
    this.quiet = text !== null;
    this.lesson.classList.toggle('hidden', text === null);
    if (text !== null) write(this.lesson.firstChild, text);
  }

  // m: the end as the server tells it; side: ours; alone: against computers; first: the quest has just been achieved; tip: what would help next time;
  // idle: they have not drunk once
  finish(m, side, rules, alone, level, first, tip, idle) {
    const them = 1 - side, time = (s) => (m.ticks[s] === null ? `${m.glasses[s]} verre${m.glasses[s] > 1 ? 's' : ''}` : seconds(m.ticks[s], rules.rate));
    write(this.title, m.won === null ? 'Ex æquo. Tout le monde remet ça.' : m.won === side ? 'Victoire. L’honneur de la promo est sauf.' : 'Défaite. Il reste des verres, et du travail.');
    write(this.facts, `Nous : ${time(side)} · Eux : ${time(them)}`);
    write(this.more, idle ? 'L’ordinateur a bu à ta place.' : `${m.kept[side]} relais sur ${rules.drinkers.length} · ${m.perfect[side]} parfait${m.perfect[side] > 1 ? 's' : ''}`);
    this.quest.classList.toggle('hidden', !first);
    this.end.classList.toggle('won', m.won === side);
    this.levels.classList.toggle('hidden', !alone);
    this.choose(level);
    write(this.wait, '');
    write(this.small, tip || 'L’abus de tapotement est dangereux pour le pouce.');
    this.small.classList.toggle('tip', !!tip);
    this.again.disabled = false;
    this.end.classList.remove('hidden');
    this.again.classList.remove('hidden');
  }

  choose(level) { [...this.levels.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('chosen', i === level)); }
  asked(text) { write(this.wait, text); this.again.disabled = true; }
  wished(text) { if (!this.again.disabled) write(this.wait, text); } // by somebody else
  start() { this.end.classList.add('hidden'); this.again.classList.add('hidden'); this.popped = null; }
  dispose() { this.box.remove(); }
}
