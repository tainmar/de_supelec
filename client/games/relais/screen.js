// What is written over the picture: the track of the sips to come, the glasses of both teams, and the panel of the end. The whole
// screen is the button, so nothing here takes a touch but the few buttons.
import { CHOKED, GOOD, POOR, STRAY, ahead, beatOf, held, isDone, missed } from './rules.js';

const WORDS = ['Parfait', 'Bien', ['Un peu tôt', 'Un peu tard'], ['Trop tôt', 'Trop tard'], 'Fausse route !'], INKS = ['#ffd56a', '#ffffff', '#c9ccd1', '#9aa0a8', '#ff8d7e'];
export const LEVELS = ['1A', '2A', '3A'];
const POP = 0.75;                       // seconds a verdict is shown
const AMBER = '#f0b93a', DRINK = '#f3e3a0', RED = '#ff8d7e', DARK = 'rgba(13,15,18,.72)';
// The track, in points: how high, where its lane and its ring are, how big what travels on it is.
export const TRACK = { high: 124, lane: 60, ring: 26, at: 54, sip: 16, slam: 21, bar: 13, beats: 3.1 };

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

// And of a handover: what it brought, or why it was missed. before: the team as it was, null when nobody knows; after: as it
// is; keys: no finger here. [title, what is under it, kind]
export function handover(rules, before, after, keys = false) {
  const { told } = after;
  if (isDone(rules, after)) return ['Cul sec !', told.passed ? 'Le dernier verre finit sur la tête' : '', 'kept'];
  if (told.passed) return after.pace >= rules.glotte && !(before?.pace >= rules.glotte) ? ['Relais !', `Élan ×${after.pace + 1} : glotte bloquée, le verre d’un trait`, 'kept'] : ['Relais !', `Élan ×${after.pace + 1} : ça accélère`, 'kept'];
  const why = { start: 'Longue gorgée partie à côté du rond', early: 'Lâché trop tôt : le verre n’était pas vide', late: 'Lâché trop tard' }[before ? missed(rules, before, told) : ''] ?? 'Verre claqué hors du rythme';
  return ['Relais raté', before?.pace ? `${why} · élan perdu` : why, 'missed'];
}

// And of a whole race, when they are nearly always on the same side of it. offs: ticks from the beat, of each tap; idle: what to do,
// for whoever has never done it; misses: why each handover was missed (`missed` of rules.js), which comes first. '' otherwise.
export function advice(rules, offs, idle = '', misses = [], keys = false) {
  if (!offs.length) return idle;
  const count = (why) => misses.filter((m) => m === why).length, [start, early, late] = ['start', 'early', 'late'].map(count);
  if (misses.length > 1) {
    if (early >= late && early >= start) return `Relais ratés : garde ${keys ? 'espace enfoncée' : 'le doigt'} jusqu’à ce que le bout de la barre soit dans le rond.`;
    if (late >= start) return `Relais ratés : lâche ${keys ? 'espace' : 'le doigt'} dès que le bout de la barre est dans le rond.`;
    return 'Relais ratés : la barre se commence pile dans le rond.';
  }
  const missed = offs.filter((d) => Math.abs(d) > rules.windows[1]), after = missed.filter((d) => d > 0).length;
  if (missed.length < 6 || missed.length < offs.length / 3) return '';
  if (after > missed.length * 0.75) return 'Tu tapes trop tard : devance le cercle.';
  return after < missed.length * 0.25 ? 'Tu tapes trop tôt : attends le cercle.' : '';
}

export class Screen {
  // on: { leave, again, invite, level(n), skip }
  constructor(root, on, phone) {
    this.phone = phone;
    this.box = el('div', 'relais');
    this.lane = el('canvas', 'track');
    this.ink = this.lane.getContext('2d');
    this.strips = [this.strip('mine'), this.strip('theirs')];
    this.board = el('div', 'board'); this.board.append(...this.strips.map((s) => s.box));
    this.leave = el('button', 'leave', '✕'); this.leave.setAttribute('aria-label', 'Quitter');
    this.turn = el('div', 'turn'); this.word = el('div', 'word'); this.word.append(el('b'), el('span'));
    this.hint = el('div', 'hint', phone ? '' : 'Espace : boire · la garder enfoncée sur la barre, la lâcher au bout');
    this.lesson = el('div', 'lesson hidden'); this.skip = el('button', 'skip', 'Passer'); this.lesson.append(el('p'), this.skip);
    this.veil = el('div', 'veil', 'On sort les verres…');
    this.end = el('div', 'end hidden');
    this.title = el('h2'); this.facts = el('p'); this.more = el('p'); this.quest = el('p', 'quest', 'Mission accomplie : Trophée Ricard'); this.wait = el('p', 'wait');
    this.levels = el('div', 'levels'); this.levels.append(el('span', '', 'Adversaires :'), ...LEVELS.map((l, i) => { const b = el('button', '', l); b.addEventListener('click', () => on.level(i)); return b; }));
    this.invite = el('button', 'friends', 'Inviter');
    this.end.append(this.title, this.quest, this.facts, this.more, this.levels, this.invite, this.wait, this.small = el('small'));
    this.again = el('button', 'again primary hidden', 'Revanche');
    this.box.append(this.lane, this.board, this.leave, this.turn, this.word, this.hint, this.lesson, this.end, this.again, this.veil);
    for (const [b, f] of [[this.leave, on.leave], [this.again, on.again], [this.invite, on.invite], [this.skip, on.skip]]) b.addEventListener('click', f);
    root.append(this.box);
    Object.assign(this, { popped: null, flash: 0, owed: null, extra: null, shake: 0 });
  }

  strip(cls) {
    const box = el('div', 'strip ' + cls), name = el('span', 'name'), row = el('div', 'row'), pace = el('span', 'pace');
    const glasses = Array.from({ length: 6 }, () => { const g = el('i'); g.append(el('u')); return g; });
    row.append(...glasses);
    box.append(name, row, pace);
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
      write(pace, 'Élan ×' + (t.pace + 1));
      pace.dataset.n = '×' + (t.pace + 1);
      if (pace.n !== t.pace) { pace.classList.toggle('up', pace.n < t.pace); pace.classList.toggle('down', pace.n > t.pace); void pace.offsetWidth; pace.n = t.pace; }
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

  // A tap of ours has been judged. before: the team as it was.
  verdict(rules, before, told, now) {
    const slam = told.passed !== null, beat = slam ? held(rules, before)?.until ?? told.tick : beatOf(rules, before, told.tick) ?? told.tick;
    this.popped = { verdict: told.verdict, word: slam ? '' : wordFor(rules, before, told), at: now, off: told.tick - beat, slam, kept: told.passed };
    if (told.verdict < CHOKED) this.flash = 1;
    if (told.verdict === CHOKED || told.passed === false) this.shake = 1;
  }

  // The track: the sips our team owes come from the right, each one is due when it is in the ring, and the one that slams the
  // glass looks like nothing else. team: ours; turn: whether this glass is ours to drink; tag(glass): whose it is, in a word;
  // drinks(glass): whether it is ours too; show: a finger shows what to do.
  track(rules, team, tick, now, dt, { turn, tag, drinks = () => turn, over = false, show = false }) {
    if (now > (this.wordEnds ?? Infinity)) { this.word.classList.remove('on'); this.wordEnds = undefined; }
    const upright = innerHeight > innerWidth, wide = Math.round(upright ? innerWidth - 24 : Math.max(300, Math.min(640, innerWidth * 0.66))), high = TRACK.high;
    const ratio = Math.min(2, devicePixelRatio || 1), c = this.ink;
    if (this.size !== wide * ratio) { this.size = wide * ratio; this.lane.width = wide * ratio; this.lane.height = high * ratio; this.lane.style.width = wide + 'px'; this.lane.style.height = high + 'px'; }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, wide, high);
    const done = isDone(rules, team);
    this.lane.classList.toggle('hidden', over || done);
    this.flash *= Math.exp(-dt * 9); this.shake *= Math.exp(-dt * 7);
    this.shown = []; // what is on the track now, for whoever checks it: { tick, glass, slam: it is a long gulp, long, x, end, label }
    if (over || done) return;
    const { lane, ring: R, at: x0 } = TRACK, y = high - lane / 2 - 6, every = rules.paces[team.pace], far = rules.paces[0] * (wide < 420 ? 2.5 : TRACK.beats), per = (wide - x0 - 22) / far;
    const x = (t) => x0 + (t - tick) * per, faint = turn ? 1 : 0.5, keys = !this.phone, above = y - lane / 2 - 14;
    c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const text = (word, tx, ty, ink, size = 15) => {
      c.font = `800 ${size}px system-ui, sans-serif`;
      const half = c.measureText(word).width / 2 + 4, px = Math.max(half, Math.min(wide - half, tx));
      c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.65)'; c.strokeText(word, px, ty); c.fillStyle = ink; c.fillText(word, px, ty);
    };
    // What is written over the lane is placed at the end, what matters most first: { rank, forms: from the longest to the shortest,
    // at, ink, size }. No word is ever over another one: it goes to the right of it, or is shorter, or waits.
    const words = [];
    // the lane, and the beats that go by on it whether one drinks or not
    const path = () => { c.beginPath(); c.roundRect(2, y - lane / 2, wide - 4, lane, lane / 2); };
    c.fillStyle = DARK; path(); c.fill();
    if (team.pace) { c.globalAlpha = 0.25 + 0.15 * team.pace; c.lineWidth = 2.5; c.strokeStyle = AMBER; path(); c.stroke(); c.globalAlpha = 1; } // the faster, the hotter
    c.save(); path(); c.clip();
    c.fillStyle = '#fff'; c.globalAlpha = 0.16;
    for (let b = team.beat + Math.ceil((tick - 12 - team.beat) / every) * every; b < tick + far + 8; b += every) c.fillRect(x(b) - 1, y - lane / 2, 2, lane);
    const owed = ahead(rules, team, tick, far + 10), slam = owed.find((n) => n.long && n.glass === team.glass);
    // a small sip has a price: the slam is a beat further. Said where it shows.
    if (this.owed?.glass === team.glass && this.owed.start === team.beat && slam.tick > this.owed.slam) {
      this.extra = { tick: this.owed.slam, at: now };
      if (this.popped?.word && now - this.popped.at < 300 && !this.popped.more) { this.popped.more = true; this.popped.word += ' : +1 gorgée'; }
    }
    this.owed = { glass: team.glass, start: team.beat, slam: slam.tick };
    // what links the sips of one glass
    for (const g of [team.glass, team.glass + 1]) {
      const of = owed.filter((n) => n.glass === g), end = of.find((n) => n.long);
      if (!of.length) continue;
      c.globalAlpha = 0.3 * faint; c.strokeStyle = DRINK; c.lineWidth = 6;
      c.beginPath(); c.moveTo(Math.max(x0, x(of[0].tick)), y); c.lineTo(end ? x(end.tick) : wide, y); c.stroke();
      if (end && !end.down) this.bar(c, x(end.tick), x(end.tick + end.long), y, wide, g === team.glass ? faint : 0.55, false);
    }
    c.restore();
    // the ring: where a sip is due
    const next = owed[0], p = ((((tick - team.beat) % every) + every) % every) / every, onIt = tick > team.beat - every / 2 ? Math.max(0, 1 - Math.min(p, 1 - p) * every / 5) : 0;
    const ink = next.long ? AMBER : '#ffffff', rx = x0 + this.shake * 4 * Math.sin(now / 18);
    if (this.flash > 0.03) { c.globalAlpha = 0.6 * this.flash; c.fillStyle = INKS[this.popped?.verdict ?? 1]; c.beginPath(); c.arc(x0, y, R + 10 * (1 - this.flash), 0, 7); c.fill(); }
    c.globalAlpha = 0.5 * faint; c.lineWidth = 8 + 2 * onIt; c.strokeStyle = '#000'; c.beginPath(); c.arc(rx, y, R, 0, 7); c.stroke();
    c.globalAlpha = faint; c.lineWidth = 4 + 2 * onIt; c.strokeStyle = ink; c.beginPath(); c.arc(rx, y, R, 0, 7); c.stroke();
    // what is owed, the nearest last so that it is on top
    for (let i = owed.length - 1; i >= 0; i--) {
      const n = owed[i], nx = x(n.tick), mine = n.glass === team.glass;
      const gone = n.down ? 0 : Math.max(0, Math.min(1, (tick - n.tick - rules.windows[POOR]) / 8)), alpha = (1 - gone) * (mine ? faint : 0.55);
      if (nx > wide - 8 || alpha <= 0) continue;
      const first = owed.findIndex((o) => o.glass === n.glass) === i, last = n.glass === rules.drinkers.length - 1, end = n.tick + n.long;
      const label = !n.long || !(mine ? turn : drinks(n.glass)) ? (first && !mine && !(owed[0].down && nx < x0 + 240) ? tag(n.glass) : '') // not under what the finger is told
        : n.down ? (end - tick <= every * 0.6 ? 'LÂCHE !' : 'TIENS…')
        : (last ? 'CUL SEC : ' : n.whole ? 'GLOTTE BLOQUÉE : ' : '') + (keys ? 'GARDE ESPACE' : 'APPUIE ET TIENS');
      const item = { tick: n.tick, glass: n.glass, slam: !!n.long, long: n.long, end: x(end), x: nx, label: '' };
      this.shown.push(item);
      c.globalAlpha = alpha;
      if (n.long) {
        if (n.down) this.bar(c, x0, Math.max(x0, x(end)), y, wide, 1, true, now);
        this.slam(c, Math.max(n.down ? x0 : -99, x(end)), y, 1 + 0.08 * Math.sin(now / 110), mine && turn ? AMBER : '#c9a24a');
        if (!n.down) { c.beginPath(); c.arc(nx, y, TRACK.sip + 2, 0, 7); c.fillStyle = mine && turn ? AMBER : '#c9a24a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(40,30,0,.8)'; c.stroke(); c.beginPath(); c.arc(nx - 4.5, y - 5, 4, 0, 7); c.fillStyle = 'rgba(255,255,255,.75)'; c.fill(); }
      } else {
        const added = this.extra?.tick === n.tick && now - this.extra.at < 900;
        c.beginPath(); c.arc(nx, y, TRACK.sip, 0, 7); c.fillStyle = added ? RED : DRINK; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(40,30,0,.75)'; c.stroke();
        c.beginPath(); c.arc(nx - 4.5, y - 5, 4, 0, 7); c.fillStyle = 'rgba(255,255,255,.75)'; c.fill();
        if (added) words.push({ rank: 3, forms: ['+1 gorgée'], at: nx, ink: RED, size: 14, alpha });
      }
      if (label) words.push({ rank: n.down ? 0 : n.long ? 2 : 4, forms: [label, ...(/ : /.test(label) ? [label.split(' : ')[0]] : [])], at: n.long ? Math.max(nx, x0 + (n.down ? 150 : 84)) : nx + 8, ink: n.long ? AMBER : '#ecebe6', size: n.long ? 18 : 14, alpha, item });
    }
    c.globalAlpha = 1;
    if (tick < team.beat - every / 2 && !team.glass && !this.quiet) { // the count before the first sip
      const n = Math.ceil((team.beat - tick) / every);
      if (n < rules.countIn && n > 0) text(String(n), x0, y + 1, '#fff', 28);
    }
    // the tap just judged stays where it was when the finger came down: before the ring is too early, past it too late
    const age = this.popped ? (now - this.popped.at) / 1000 : POP;
    if (age < POP) {
      const { verdict, word, off, slam: was, kept } = this.popped, px = Math.max(14, Math.min(wide - 14, x0 - off * per)), k = Math.min(1, age * 5), ink2 = was && !kept ? RED : INKS[verdict];
      c.globalAlpha = Math.min(1, (POP - age) * 4);
      if (was) this.slam(c, px, y + (kept ? 5 * k : 0), 1 + (kept ? 0.4 * k : 0), ink2);
      else if (verdict !== CHOKED) {
        c.lineWidth = 3; c.strokeStyle = ink2; c.beginPath(); c.arc(px, y, TRACK.sip + (verdict <= GOOD ? 16 : 3) * k, 0, 7); c.stroke();
        if (verdict > GOOD) { c.beginPath(); c.arc(px, y, TRACK.sip, 0, 7); c.fillStyle = ink2; c.fill(); }
      }
      if (word) words.push({ rank: 1, forms: [word], at: x0 + 6, up: 6 * Math.min(1, age * 2.5), ink: ink2, size: 22 * (0.7 + 0.45 * k - 0.15 * Math.min(1, age * 4.5)), most: 22, alpha: c.globalAlpha });
    }
    c.globalAlpha = 1;
    if (show && turn) { // the lesson: the word for it, as it comes
      if (!next.long && Math.abs(next.tick - tick) < every * 0.45 && age >= POP) words.push({ rank: 1, forms: [keys ? 'ESPACE' : 'TAPE'], at: x0 + 6, ink: '#fff', size: 18, alpha: 1 });
      this.finger(c, x0, y, next.tick - tick, next.down ? next.long : 0, every, !!next.long && !next.down);
    }
    this.place(c, words, wide, text, above);
  }

  // Writes the words over the lane, none over another. `written`: where, for whoever checks it.
  place(c, words, wide, text, above) {
    const taken = this.written = [], free = (from, to) => from >= 0 && to <= wide && taken.every((t) => to < t.from || from > t.to);
    for (const w of words.sort((a, b) => a.rank - b.rank)) {
      const half = (form) => { c.font = `800 ${w.most ?? w.size}px system-ui, sans-serif`; return c.measureText(form).width / 2 + 4; };
      for (const form of w.forms) {
        const h = half(form), near = Math.max(h, Math.min(wide - h, w.at)), beside = [near, ...taken.map((t) => t.to + h + 6).sort((a, b) => a - b)].filter((px) => px >= near);
        const px = beside.find((px) => free(px - h, px + h));
        if (px === undefined) continue;
        taken.push({ from: px - h, to: px + h, word: form });
        if (w.item) w.item.label = form;
        c.globalAlpha = w.alpha;
        text(form, px, above - (w.up ?? 0), w.ink, w.size);
        break;
      }
    }
    c.globalAlpha = 1;
  }

  // Where the finger leaves, and the glass is slammed: a block, with the way the glass goes.
  slam(c, x, y, k, ink) {
    const h = TRACK.slam * k;
    c.beginPath(); c.roundRect(x - h, y - h, 2 * h, 2 * h, 7); c.fillStyle = ink; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(40,30,0,.8)'; c.stroke();
    c.beginPath(); c.moveTo(x - h * 0.5, y - h * 0.3); c.lineTo(x, y + h * 0.35); c.lineTo(x + h * 0.5, y - h * 0.3); c.lineWidth = 4.5 * k; c.strokeStyle = '#1b1404'; c.stroke();
  }

  // The long gulp: what joins the tap that starts it to the one that slams the glass. on: the finger is down on it.
  bar(c, from, to, y, wide, alpha, on, now = 0) {
    const h = TRACK.bar, a = Math.max(-40, from), b = Math.min(wide + 40, to);
    if (b <= a) return;
    c.save();
    c.globalAlpha = alpha * (on ? 0.95 : 0.8);
    c.beginPath(); c.roundRect(a, y - h, b - a, 2 * h, h); c.fillStyle = on ? '#ffd56a' : AMBER; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(40,30,0,.8)'; c.stroke();
    if (on) { c.globalAlpha = 0.35 + 0.25 * Math.sin(now / 60); c.beginPath(); c.roundRect(a + 4, y - h + 4, Math.max(0, b - a - 8), 6, 3); c.fillStyle = '#fff'; c.fill(); }
    c.restore();
  }

  // A finger that does what is asked, on the beat, for whoever has never done it: it comes from under the screen. left: ticks
  // until it comes down; stay: how long it is down for once it is; waits: it is not down yet, and will have to stay.
  finger(c, x, y, left, stay, every, waits) {
    const near = every * 0.45, k = stay ? 1 : 1 - Math.min(1, Math.abs(left) / near);
    const press = stay ? Math.max(0, Math.min(1, (left + stay) / 7 + 1)) : waits && left < 0 ? 1 : Math.max(0, 1 - Math.abs(left) / 7);
    if (k <= 0) return;
    const fx = x + 4, fy = y + 14 - 9 * press;
    c.globalAlpha = 0.95 * Math.min(1, k * 2.5);
    c.beginPath(); c.roundRect(fx - 9, fy - 6, 18, 90, 9); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = 'rgba(0,0,0,.7)'; c.stroke();
    if (press > 0.2) { c.globalAlpha = press * 0.9; c.lineWidth = 3; c.strokeStyle = '#fff'; c.beginPath(); c.arc(fx, fy + 3, 14 + 10 * (1 - press), 0, 7); c.stroke(); }
    c.globalAlpha = 1;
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
    this.board.classList.add('hidden'); // the panel says it all, and is in its place
  }

  choose(level) { [...this.levels.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('chosen', i === level)); }
  asked(text) { write(this.wait, text); this.again.disabled = true; }
  wished(text) { if (!this.again.disabled) write(this.wait, text); } // by somebody else
  start() { this.board.classList.remove('hidden'); this.end.classList.add('hidden'); this.again.classList.add('hidden'); this.popped = this.owed = this.extra = null; }
  dispose() { this.box.remove(); }
}
