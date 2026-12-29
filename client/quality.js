// How finely the game is drawn: low, medium or high, chosen by itself until the player chooses.
//
// A phone short of memory closes the page without a word, while the campus loads or just after. The page leaves a mark
// while that may happen. Finding it at the next visit means that the last one ended there: this one is then drawn in low
// quality, whose pictures take half the memory.
export const LEVELS = ['low', 'medium', 'high'];
const KEY = 'desupelec.graphics', MARK = 'desupelec.arriving', LIGHT = 'desupelec.light';
const SAFE = 25; // seconds on the campus without trouble: it holds
const RETURN = 5000; // milliseconds after the page is on show again
const FORGET = 7 * 24 * 3600 * 1000; // a phone may have been short of memory for another reason: try again a week later

export class Quality {
  // store: localStorage, or what stands for it in the tests. memory: what the browser says of it, in GB, if it does.
  // asked: a level for this visit alone, whatever was chosen. If the phone does not stand it, the next visits do not care.
  constructor({ store = null, phone = false, memory = undefined, before = undefined, now = Date.now(), asked = undefined } = {}) {
    Object.assign(this, { store, phone, on: 0, arriving: false, back: -Infinity });
    this.ended = this.read(MARK) !== null; // the last visit ended while it arrived
    if (this.ended) { this.write(MARK, null); this.write(LIGHT, now); }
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

  get automatic() { return this.tight ? 'low' : this.phone || this.slow ? 'medium' : 'high'; }
  get level() { return this.chosen === 'auto' ? this.automatic : this.chosen; }
  // In the menu. A choice also forgets that the phone was short of memory.
  choose(level) {
    this.chosen = level;
    this.write(KEY, level); // auto too: the setting of before would come back
    if (level !== 'auto') { this.write(LIGHT, null); this.tight = false; }
  }
  // Too slow, on a computer: one step down, until the page is closed.
  lower() { if (this.chosen !== 'auto' || this.level !== 'high') return false; this.slow = true; return true; }

  // Largest side of a photo, and pixels drawn per point of the drawn textures.
  get photo() { return this.start === 'low' ? 256 : this.phone ? 512 : Infinity; }
  get finest() { return this.start === 'low' ? 2 : 4; }
  // Pixels drawn for each point of a screen that has dpr of them.
  sharpness(dpr) {
    if (this.level === 'low') return 1;
    if (this.phone) return Math.min(dpr, this.level === 'high' ? 2 : 1.5); // small, very dense screens: 1 would look blurry
    return this.level === 'high' ? Math.min(dpr, 1.5) : 1;
  }

  // The campus starts loading; a second goes by there, seen or not. The browser may close a page that is not on show: that says nothing.
  // Computers have the memory, and their tabs are closed at once, without a word either.
  arrive() { this.arriving = this.phone && !this.asked; this.on = 0; if (this.arriving) this.write(MARK, 1); }
  show(visible, now = Date.now()) {
    if (visible) this.back = now;
    if (this.arriving) this.write(MARK, visible ? 1 : null);
  }
  second() { if (this.arriving && ++this.on >= SAFE) this.leave(); }
  leave() { this.arriving = false; this.write(MARK, null); }
  // The browser took the graphics card back. From a phone, and a page that was on show: it asks for too much, as if the
  // phone had closed the page. One that comes back into view only learns then what it lost while it was away.
  failed(now = Date.now()) {
    if (!this.phone || this.asked || now - this.back < RETURN) return;
    this.arriving = false; // the page reloads: that must not take the mark away
    this.write(MARK, 1);
  }
}
