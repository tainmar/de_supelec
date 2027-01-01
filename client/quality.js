// How finely the game is drawn: low, medium or high, chosen by itself until the player chooses.
//
// A phone short of memory closes the page without a word, while the campus loads or just after. The page leaves a mark
// while that may happen. Finding it at the next visit means that the last one ended there: this one is then drawn in low
// quality, whose pictures take half the memory. Two windows may arrive at the same time: each has its own mark, and a lock that
// the browser gives back when the page is gone, whatever took it. A mark whose lock is held is that of a visit going on.
export const LEVELS = ['low', 'medium', 'high'];
// What high quality adds: shading of the surfaces, reflections on the floors, detailed furniture and trees everywhere,
// blades of grass, clouds, shadows in the corners and sunbeams, glow of the lights. bench.js measures them one by one.
export const PARTS = ['surfaces', 'floors', 'models', 'grass', 'sky', 'air', 'glow'];
// The same for medium quality, that of phones: reflections, grain and wear of the surfaces, live shadows of the sun, dark corners,
// trees, smooth edges.
export const PHONE_PARTS = ['shine', 'wear', 'sun', 'corners', 'trees', 'smooth'];
const KEY = 'desupelec.graphics', MARK = 'desupelec.arriving', LIGHT = 'desupelec.light';
const SAFE = 25; // seconds on the campus without trouble: it holds
const RETURN = 5000; // milliseconds after the page is on show again
const FORGET = 7 * 24 * 3600 * 1000; // a phone may have been short of memory for another reason: try again a week later

// The marks of the visits that were cut while they arrived: no window holds their lock any more. Browsers only tell on a safe
// address; elsewhere, or without an answer, every mark is one. A computer may be too busy to answer at once: there is time,
// since most visits find no mark, and ask nothing.
const marksIn = (store) => { try { return Array.from({ length: store.length }, (_, i) => store.key(i)).filter((key) => key.startsWith(MARK)); } catch { return []; } };
export async function cutArrivals(store, locks = globalThis.navigator?.locks) {
  const marks = marksIn(store);
  if (!marks.length || !locks) return marks;
  // the second wait: a page that was kept busy finds the answer right behind the end of the first one
  const late = new Promise((done) => { setTimeout(() => setTimeout(done, 100), 3000); });
  const all = await Promise.race([locks.query().catch(() => null), late]);
  const left = marksIn(store); // less those of the windows that have arrived meanwhile
  return marks.filter((mark) => left.includes(mark) && !all?.held.some((lock) => lock.name === mark));
}

const newMark = () => `${MARK} ${Math.random().toString(36).slice(2)}`;

export class Quality {
  // store: localStorage, or what stands for it in the tests. memory: what the browser says of it, in GB, if it does.
  // cut: marks of the visits that ended while they arrived. locks: those of the browser, to hold one's own.
  // asked: a level for this visit alone, whatever was chosen. If the phone does not stand it, the next visits do not care.
  constructor({ store = null, phone = false, memory = undefined, before = undefined, now = Date.now(), asked = undefined, cut = marksIn(store), locks = undefined } = {}) {
    Object.assign(this, { store, phone, locks, own: newMark(), on: 0, arriving: false, back: -Infinity, without: new Set(), sharpest: Infinity });
    this.ended = cut.length > 0; // the last visit ended while it arrived
    if (this.ended) { for (const mark of cut) this.write(mark, null); this.write(LIGHT, now); }
    const light = Number(this.read(LIGHT)) || 0;
    this.tight = now - light < FORGET || memory <= 2;
    const chosen = this.read(KEY);
    if (LEVELS.includes(chosen) || chosen === 'auto') this.chosen = chosen;
    // before there were three of them: what differs from the default of the time was chosen
    else if (before === 'high' && phone) this.write(KEY, this.chosen = 'high');
    else if (before === 'low' && !phone) this.write(KEY, this.chosen = 'medium');
    else this.chosen = 'auto';
    // a choice that has just closed the page would close it again
    if (this.ended && this.chosen !== 'low') this.choose('auto');
    if (LEVELS.includes(asked)) this.chosen = this.asked = asked;
    this.start = this.level; // the pictures are drawn once, at this level
  }

  read(key) { try { return this.store?.getItem(key) ?? null; } catch { return null; } }
  write(key, value) { try { if (value === null) this.store?.removeItem(key); else this.store?.setItem(key, String(value)); } catch { /* storage unavailable */ } }

  // Each window writes its own and no other: two of them hidden at the same instant do not hear of each other in time.
  mark(on) { this.write(this.own, on ? 1 : null); }

  get automatic() { return this.tight ? 'low' : this.phone || this.slow ? 'medium' : 'high'; }
  get level() { return this.chosen === 'auto' ? this.automatic : this.chosen; }
  // In the menu. A choice also forgets that the phone was short of memory.
  choose(level) {
    this.chosen = level;
    this.write(KEY, level); // auto too: the setting of before would come back
    if (level !== 'auto') { this.write(LIGHT, null); this.tight = false; }
  }
  // On the entrance screen, after a visit that the phone closed.
  get notice() { return `Ton téléphone a coupé la dernière visite${this.level === 'low' ? ' : cette fois, le campus se charge en version légère.' : '. Si ça recommence, choisis la qualité «\u00a0Basse\u00a0».'}`; }
  // Which of the PARTS are drawn; the mirror reflects in every quality.
  get fine() {
    const { level, without } = this;
    return { ...Object.fromEntries(PARTS.map((part) => [part, level === 'high' && !without.has(part)])), mirror: true };
  }
  // Too slow, on a computer: one step down, until the page is closed.
  lower() { if (this.chosen !== 'auto' || this.level !== 'high') return false; this.slow = true; return true; }

  // Largest side of a photo, and pixels drawn per point of the drawn textures.
  get photo() { return this.start === 'low' ? 256 : this.phone ? 512 : Infinity; }
  get finest() { return this.start === 'low' || this.phone ? 2 : 4; }
  // Pixels drawn for each point of a screen that has dpr of them.
  sharpness(screen) {
    const dpr = Math.min(screen, this.sharpest);
    if (this.level === 'low') return 1;
    if (this.phone) return Math.min(dpr, this.level === 'high' ? 2 : 1.5); // small, very dense screens: 1 would look blurry
    return this.level === 'high' ? Math.min(dpr, 1.5) : 1;
  }

  // The campus starts loading; a second goes by there, seen or not. The browser may close a page that is not on show: that says nothing.
  // Computers have the memory, and their tabs are closed at once, without a word either.
  arrive() {
    this.arriving = this.phone && !this.asked;
    this.on = 0;
    if (!this.arriving) return;
    this.free?.();
    this.locks?.request(this.own, () => new Promise((free) => { this.free = free; })).catch(() => {});
    this.mark(true);
  }
  show(visible, now = Date.now()) {
    if (visible) this.back = now;
    if (this.arriving) this.mark(visible);
  }
  second() { if (this.arriving && ++this.on >= SAFE) this.leave(); }
  leave() { this.arriving = false; this.mark(false); this.free?.(); } // in that order: see cutArrivals
  // The browser took the graphics card back. From a phone, and a page that was on show: it asks for too much, as if the
  // phone had closed the page. One that comes back into view only learns then what it lost while it was away.
  failed(now = Date.now()) {
    if (!this.phone || this.asked || now - this.back < RETURN) return;
    this.arriving = false; // the page reloads: nothing it does until then must take the mark away
    this.free?.();
    this.mark(true);
    this.own = newMark();
  }
}

// Where the graphics card of a phone cannot keep up, a picture misses its turn and the one before stays twice as long. The
// next ones are then drawn a little smaller and stretched: by steps too small to be noticed, and back as soon as the place is
// lighter. Nothing is allocated for that: only a part of the buffer is drawn. In low and medium quality; see also Resolution.
const STEP = 0.93, SMALLEST = STEP ** 7; // of the width and of the height: 0.6, any blurrier and players are hard to see
const LATE = 25; // milliseconds: more than one turn of a screen that shows 60 pictures per second
const LOOK = 30, LATELY = 240, MANY = 4; // pictures looked at, for a jam and for a jolt now and then, and how many of them may be late before it draws less
const CALM = 3000, LONG = 15_000; // milliseconds before it tries to draw more: at first, and at most
const REST = 30_000; // and before it tries anything again, when drawing less did not help
const SETTLE = 4; // pictures already on their way when it changes
export class Sharpness {
  constructor() { this.again(); }
  // From the start: another level of quality, or a page that comes back.
  again() { Object.assign(this, { part: 1, small: 0, sure: 0, rest: 0, wait: SETTLE, calm: 0, patience: CALM, tried: false, times: [] }); }
  change(part) { Object.assign(this, { part, wait: SETTLE, calm: 0, times: [] }); return true; }

  // A picture stayed that long on the screen. True when the next ones have another size: this.part of the full width.
  shown(ms) {
    if (ms > 250) { this.times.length = 0; return false; } // the page was away, or loading
    if (this.wait > 0) { this.wait--; return false; }
    if (this.rest > 0) { this.rest -= ms; return false; }
    const { times, part } = this;
    if (times.push(ms) > LATELY) times.shift();
    const late = times.filter((t) => t > LATE).length, jam = times.slice(-LOOK).filter((t) => t > LATE).length, mean = times.reduce((a, b) => a + b, 0) / times.length;
    this.calm += ms;
    if (this.small) { // back at the full size for a moment, to compare
      if (times.length < LOOK) return false;
      const helps = mean > this.small * 1.1;
      this.small = 0;
      if (helps) { this.sure = REST; return this.change(SMALLEST); }
      this.rest = REST; // something else is slow: iPhones cap pages at 30 in low power mode
      return false;
    }
    if (this.sure > 0) this.sure -= ms; // true of that place, for a while
    if (jam >= MANY || late > (this.tried ? 1 : MANY)) {
      this.calm = 0;
      if (part > SMALLEST + 0.001) {
        if (this.tried) this.patience = Math.min(LONG, this.patience * 3); // it had just drawn more: too soon
        this.tried = false;
        return this.change(Math.max(SMALLEST, part * STEP));
      }
      // As small as it gets, and still late. Does it help at all? Only the same place at the full size can tell: the
      // pictures before were those of a lighter one
      if (times.length < LOOK || this.sure > 0) return false;
      this.small = mean;
      return this.change(1);
    }
    if (this.tried && this.calm > CALM) { this.tried = false; this.patience = Math.max(CALM, this.patience / 2); } // that was right
    if (part === 1 || this.calm < this.patience) return false;
    this.tried = true;
    this.sure = 0;
    return this.change(part / STEP > 0.99 ? 1 : part / STEP);
  }
}

// The same in high quality, whose effects read the whole buffer: it is allocated again. One step at a time, and a step back if
// it did not help. The level of quality is left alone: phones start on medium, so high is always the player's choice.
export class Resolution {
  constructor() { this.scale = 1; this.again(); }
  again() { Object.assign(this, { slow: 0, before: 0, wait: 0, sum: 0, done: false }); }

  // Called once per second while playing. True when the scale has changed. mirror: it was on show, which costs much more
  // than the rest of the campus. What such a second takes does not count.
  second(fps, mirror) {
    if (mirror && !this.wait) this.slow = this.sum = 0;
    if (mirror || this.done) return false;
    if (this.wait > 0) {
      if (--this.wait < 3) this.sum += fps; // skip the second in which the buffers were reallocated
      if (this.wait > 0) return false;
      this.done = this.sum / 3 < this.before * 1.1;
      this.sum = this.slow = 0;
      if (this.done) this.scale /= 0.8;
      return this.done;
    }
    this.slow = fps < 45 ? this.slow + 1 : 0;
    this.sum = this.slow ? this.sum + fps : 0;
    if (this.slow < 4) return false;
    if (this.scale < 0.6) { this.done = true; return false; } // any blurrier and players are hard to see
    this.before = this.sum / this.slow;
    this.sum = 0;
    this.wait = 4;
    this.scale *= 0.8;
    return true;
  }
}
