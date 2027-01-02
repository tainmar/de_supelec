// What one may answer to a student who asks something: two or three words, under the thumb or on the keys 1 to 3. The server asks
// and listens (crates/server/src/questions.rs): here is only what shows, and when it goes away.
import { TALK_REACH } from '/shared/campus.js';

const READ = 450;              // ms: they appear, and come back, where the button of the moment was: the thumb may still be on its way
const AWAY = TALK_REACH + 40;  // units: one has walked off. The server lets them go a little later

export class Answers {
  // el: where they show; reply(n, a): says to the server which one was chosen
  constructor(el, reply) { Object.assign(this, { el, reply, asked: null, shown: false }); }

  get on() { return !!this.asked; }
  get box() { return this.shown ? this.el.getBoundingClientRect() : null; } // what the bubbles leave free

  // n: who asks; s: what; a: the answers. left: ms to choose. now: performance.now()
  ask({ n, s, a }, left, now) {
    this.close();
    this.asked = { n, s, a, since: now, until: now + left };
    this.el.setAttribute('aria-label', s);
    this.el.replaceChildren(...a.map((text, k) => {
      const b = document.createElement('button'), key = document.createElement('kbd');
      key.textContent = k + 1;
      b.append(key, text);
      // not a click: an iPhone makes none while the other thumb holds the stick
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.choose(k, performance.now()); });
      b.addEventListener('click', () => this.choose(k, performance.now()));
      return b;
    }));
  }

  // Somebody speaks. The ms that their bubble stays when it is the question; whoever says anything else no longer waits for an answer.
  // mine: it is said to this player. What they tell a friend beside them leaves the question as it is.
  says(n, text, now, mine = true) {
    if (!mine || this.asked?.n !== n) return null;
    if (this.asked.s === text) return this.asked.until - now;
    this.close();
    return null;
  }

  // One spoke to somebody else, or they ran away: no answer is expected any more.
  letGo(n) { if (this.asked?.n === n) this.close(); }

  // Each picture. me: where one is; them: where the one who asks is, if they are to be seen. busy: something else is on the screen
  update(now, me, them, busy) {
    if (!this.asked) return;
    if (now > this.asked.until || !them || !me || Math.hypot(them[0] - me[0], them[1] - me[1]) > AWAY) { this.close(); return; }
    if (!busy && !this.shown) this.asked.since = now;
    this.show(!busy);
  }

  // Returns whether there was something to answer.
  choose(k, now) {
    const { asked } = this;
    if (!asked || !this.shown || k >= asked.a.length || now - asked.since < READ) return false;
    this.close();
    this.reply(asked.n, k);
    return true;
  }

  close() { this.asked = null; this.show(false); }

  show(on) {
    if (on !== this.shown) this.el.classList.toggle('hidden', !(this.shown = on));
  }
}

// What the characters know of this visitor from one visit to the next: the words of scenes.json, kept by the page. The server only
// speaks differently for it.
export class Memory {
  constructor(store, send) { Object.assign(this, { store, send }); try { this.all = new Set(JSON.parse(store?.getItem('desupelec.memory') ?? '[]')); } catch { this.all = new Set(); } }
  keep(facts) { if (!facts?.length) return; for (const f of facts) this.all.add(f); try { this.store?.setItem('desupelec.memory', JSON.stringify([...this.all])); } catch { /* storage unavailable */ } }
  tell() { this.send([...this.all]); }
}

// What one has achieved since the page was opened, for the students to speak of: each thing once, whatever one does again.
export class Deeds {
  // send(ids): tells the server all that nobody has spoken of yet
  constructor(send) { Object.assign(this, { send, news: new Set(), told: new Set() }); }
  did(id) { if (!this.told.has(id)) { this.news.add(id); this.tell(); } }
  tell() { if (this.news.size) this.send([...this.news]); }
  spokenOf(id) { this.news.delete(id); this.told.add(id); }
}
